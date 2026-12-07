import "server-only";

import { createHmac } from "node:crypto";

type Scope = "pair" | "email" | "ip";

type LimitState = {
  blockedUntil: number;
  count: number;
  windowStartedAt: number;
};

type LoginIdentity = {
  email: string;
  ip: string;
};

type LoginAccess = {
  allowed: boolean;
  retryAfterSeconds: number;
};

const limits: Record<Scope, { blockMs: number; limit: number; windowMs: number }> = {
  pair: { limit: 5, windowMs: 15 * 60_000, blockMs: 30 * 60_000 },
  email: { limit: 10, windowMs: 30 * 60_000, blockMs: 30 * 60_000 },
  ip: { limit: 30, windowMs: 15 * 60_000, blockMs: 30 * 60_000 },
};

const memoryLimits = new Map<string, LimitState>();

function normalizedEmail(email: string) {
  const normalized = email.trim().toLowerCase();
  const knownEmails = new Set([
    (process.env.TIMBERX_MANAGER_EMAIL ?? "eko-roof@ukr.net").trim().toLowerCase(),
    (process.env.TIMBERX_DIRECTOR_EMAIL ?? "khomenko.zt.ua@gmail.com").trim().toLowerCase(),
  ]);

  return knownEmails.has(normalized) ? normalized : "unknown-account";
}

function usableIp(ip: string) {
  const firstIp = ip.split(",")[0]?.trim() ?? "";
  return firstIp && firstIp !== "unknown" ? firstIp.slice(0, 128) : "";
}

function pepper() {
  return (
    process.env.TIMBERX_AUTH_RATE_LIMIT_PEPPER ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.TIMBERX_ADMIN_PASSWORD ??
    "timberx-admin-login-fallback"
  );
}

function hash(value: string) {
  return createHmac("sha256", pepper()).update(value).digest("hex");
}

function identityHashes(identity: LoginIdentity) {
  const email = normalizedEmail(identity.email);
  const ip = usableIp(identity.ip);

  return {
    emailHash: hash(`email:${email}`),
    ipHash: ip ? hash(`ip:${ip}`) : "",
    pairHash: hash(`pair:${email}:${ip || "no-ip"}`),
  };
}

function keys(identity: LoginIdentity) {
  const hashes = identityHashes(identity);
  return [
    { key: `pair:${hashes.pairHash}`, scope: "pair" as const },
    { key: `email:${hashes.emailHash}`, scope: "email" as const },
    ...(hashes.ipHash ? [{ key: `ip:${hashes.ipHash}`, scope: "ip" as const }] : []),
  ];
}

function checkMemory(identity: LoginIdentity): LoginAccess {
  const now = Date.now();
  const blockedUntil = Math.max(
    0,
    ...keys(identity).map(({ key }) => memoryLimits.get(key)?.blockedUntil ?? 0),
  );

  return {
    allowed: blockedUntil <= now,
    retryAfterSeconds: blockedUntil > now ? Math.ceil((blockedUntil - now) / 1000) : 0,
  };
}

function recordMemoryFailure(identity: LoginIdentity): LoginAccess {
  const now = Date.now();
  let blockedUntil = 0;

  if (memoryLimits.size > 5_000) {
    for (const [key, state] of memoryLimits) {
      if (state.blockedUntil <= now && now - state.windowStartedAt > 30 * 60_000) {
        memoryLimits.delete(key);
      }
    }
  }

  for (const { key, scope } of keys(identity)) {
    const policy = limits[scope];
    const existing = memoryLimits.get(key);
    const expired = !existing || now - existing.windowStartedAt >= policy.windowMs;
    const count = expired ? 1 : existing.count + 1;
    const nextBlockedUntil =
      count >= policy.limit ? Math.max(existing?.blockedUntil ?? 0, now + policy.blockMs) : existing?.blockedUntil ?? 0;

    memoryLimits.set(key, {
      count,
      windowStartedAt: expired ? now : existing.windowStartedAt,
      blockedUntil: nextBlockedUntil,
    });
    blockedUntil = Math.max(blockedUntil, nextBlockedUntil);
  }

  return {
    allowed: blockedUntil <= now,
    retryAfterSeconds: blockedUntil > now ? Math.ceil((blockedUntil - now) / 1000) : 0,
  };
}

function clearMemory(identity: LoginIdentity) {
  for (const { key, scope } of keys(identity)) {
    if (scope !== "ip") {
      memoryLimits.delete(key);
    }
  }
}

function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && serviceRoleKey ? { url, serviceRoleKey } : null;
}

async function callRpc<T>(name: string, body: Record<string, string>): Promise<T | null> {
  const config = supabaseConfig();
  if (!config) return null;

  try {
    const response = await fetch(`${config.url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: {
        apikey: config.serviceRoleKey,
        authorization: `Bearer ${config.serviceRoleKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function firstResult(value: unknown): LoginAccess | null {
  const item = Array.isArray(value) ? value[0] : value;
  if (!item || typeof item !== "object") return null;

  const result = item as Record<string, unknown>;
  const allowed = result.allowed;
  const retry = result.retry_after_seconds;
  if (typeof allowed !== "boolean") return null;

  return {
    allowed,
    retryAfterSeconds: typeof retry === "number" ? retry : 0,
  };
}

function rpcBody(identity: LoginIdentity) {
  const hashes = identityHashes(identity);
  return {
    p_ip_hash: hashes.ipHash,
    p_email_hash: hashes.emailHash,
    p_pair_hash: hashes.pairHash,
  };
}

export async function checkAdminLoginAccess(identity: LoginIdentity): Promise<LoginAccess> {
  const local = checkMemory(identity);
  const remote = firstResult(
    await callRpc<unknown>("timberx_admin_login_check", rpcBody(identity)),
  );

  if (!local.allowed || remote?.allowed === false) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(local.retryAfterSeconds, remote?.retryAfterSeconds ?? 0),
    };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export async function recordAdminLoginFailure(identity: LoginIdentity): Promise<LoginAccess> {
  const local = recordMemoryFailure(identity);
  const remote = firstResult(
    await callRpc<unknown>("timberx_admin_login_record_failure", rpcBody(identity)),
  );

  return {
    allowed: local.allowed && (remote?.allowed ?? true),
    retryAfterSeconds: Math.max(local.retryAfterSeconds, remote?.retryAfterSeconds ?? 0),
  };
}

export async function recordAdminLoginSuccess(identity: LoginIdentity) {
  clearMemory(identity);
  await callRpc<unknown>("timberx_admin_login_record_success", rpcBody(identity));
}
