import "server-only";

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const adminSessionCookie = "timberx_admin_session";
const adminSessionLifetimeSeconds = 60 * 60 * 12;

export type AdminRole = "manager" | "director";

type AdminAccount = {
  email: string;
  name: string;
  password: string | null;
  role: AdminRole;
};

const defaultManagerEmail = "eko-roof@ukr.net";
const defaultManagerName = "Віктор";
const defaultDirectorEmail = "khomenko.zt.ua@gmail.com";
const defaultDirectorName = "Олександр Хоменко";

function getAdminPassword() {
  return process.env.TIMBERX_ADMIN_PASSWORD ?? process.env.ADMIN_PASSWORD ?? null;
}

function getDirectorPassword() {
  return process.env.TIMBERX_DIRECTOR_PASSWORD ?? process.env.DIRECTOR_PASSWORD ?? null;
}

function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function getAdminAccounts(): AdminAccount[] {
  return [
    {
      email: normalizeEmail(process.env.TIMBERX_MANAGER_EMAIL ?? defaultManagerEmail),
      name: process.env.TIMBERX_MANAGER_NAME?.trim() || defaultManagerName,
      password: getAdminPassword(),
      role: "manager",
    },
    {
      email: normalizeEmail(process.env.TIMBERX_DIRECTOR_EMAIL ?? defaultDirectorEmail),
      name: process.env.TIMBERX_DIRECTOR_NAME?.trim() || defaultDirectorName,
      password: getDirectorPassword(),
      role: "director",
    },
  ];
}

function isUsablePassword(password: string | null) {
  return Boolean(password && !password.includes("PASTE_"));
}

function sessionSecret(account: AdminAccount) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

  return createHash("sha256")
    .update(`timberx-admin:${account.email}:${account.role}:${account.password}:${serviceKey}`)
    .digest();
}

function createSessionValue(account: AdminAccount) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      v: 2,
      email: account.email,
      role: account.role,
      iat: issuedAt,
      exp: issuedAt + adminSessionLifetimeSeconds,
      nonce: randomBytes(16).toString("base64url"),
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", sessionSecret(account)).update(payload).digest("base64url");

  return `${payload}.${signature}`;
}

function safeEquals(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

export function isAdminConfigured() {
  return getAdminAccounts().some((account) => account.email && isUsablePassword(account.password));
}

export function isDirectorConfigured() {
  const director = getAdminAccounts().find((account) => account.role === "director");

  return Boolean(director?.email && isUsablePassword(director.password));
}

async function getAuthenticatedAccount(): Promise<AdminAccount | null> {
  const session = (await cookies()).get(adminSessionCookie)?.value;

  if (!session || session.length > 2_048) {
    return null;
  }

  try {
    const [encodedPayload, signature, extra] = session.split(".");
    if (!encodedPayload || !signature || extra) return null;

    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as Record<string, unknown>;
    const account = getAdminAccounts().find(
      (candidate) =>
        candidate.email === payload.email &&
        candidate.role === payload.role &&
        isUsablePassword(candidate.password),
    );
    if (!account || payload.v !== 2 || typeof payload.exp !== "number" || payload.exp <= Date.now() / 1000) {
      return null;
    }

    const expectedSignature = createHmac("sha256", sessionSecret(account)).update(encodedPayload).digest("base64url");
    return safeEquals(signature, expectedSignature) ? account : null;
  } catch {
    return null;
  }
}

export async function isAdminAuthenticated() {
  return Boolean(await getAuthenticatedAccount());
}

export async function isDirectorAuthenticated() {
  return (await getAuthenticatedAccount())?.role === "director";
}

export async function getContactEditor() {
  const account = await getAuthenticatedAccount();
  return account ? account.role + ":" + account.email : null;
}

export async function getAdminRole() {
  return (await getAuthenticatedAccount())?.role ?? null;
}

export async function getAdminActorName() {
  return (await getAuthenticatedAccount())?.name ?? "Менеджер";
}

export async function createAdminSession(emailAttempt: unknown, passwordAttempt: string) {
  const accounts = getAdminAccounts();

  if (!accounts.some((account) => account.email && isUsablePassword(account.password))) {
    return { ok: false as const, error: "Адмін-пароль не налаштований." };
  }

  const normalizedEmail = normalizeEmail(emailAttempt);
  const matchedAccount = accounts.find(
    (account) =>
      account.email === normalizedEmail &&
      isUsablePassword(account.password) &&
      safeEquals(passwordAttempt, account.password as string),
  );

  if (!matchedAccount) {
    return { ok: false as const, error: "Невірний email або пароль." };
  }

  const cookieStore = await cookies();

  cookieStore.set(adminSessionCookie, createSessionValue(matchedAccount), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: adminSessionLifetimeSeconds,
  });

  return { ok: true as const, role: matchedAccount.role };
}

export async function clearAdminSession() {
  const cookieStore = await cookies();

  cookieStore.delete(adminSessionCookie);
}

// Turning off the default restores the original manager-only pilot.
export function cardIsDefault() {
  return process.env.TIMBERX_CRM_CARD_PILOT === "1" &&
    process.env.TIMBERX_CRM_CARD_DEFAULT === "1";
}

export async function canViewCardPilot() {
  if (cardIsDefault()) {
    const role = await getAdminRole();
    return role === "manager" || role === "director";
  }
  const pilot = normalizeEmail(process.env.TIMBERX_CRM_PILOT_MANAGER_EMAIL);
  if (!pilot || process.env.TIMBERX_CRM_CARD_PILOT !== "1") return false;
  const account = await getAuthenticatedAccount();
  return account?.role === "manager" && account.email === pilot;
}

export function localCardDemoEnabled() {
  return (
    process.env.TIMBERX_CRM_CARD_PILOT !== "1" &&
    process.env.TIMBERX_CRM_CARD_PREVIEW === "1" &&
    process.env.SUPABASE_SERVICE_ROLE_KEY === "demo-no-api-key" &&
    /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL || "")
  );
}

// CRM logins have no Supabase Auth row. Keep assignments stable across name changes.
export function crmOwners() {
  return getAdminAccounts().filter(a => isUsablePassword(a.password)).map(({name, email, role}) => {
    const bytes = createHash("sha256").update("timberx:crm-owner:" + role + ":" + email).digest().subarray(0,16);
    bytes[6] = (bytes[6] & 15) | 128;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = bytes.toString("hex");
    return {name, role, id: [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-")};
  });
}
