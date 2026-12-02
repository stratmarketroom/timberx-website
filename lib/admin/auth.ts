import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const adminSessionCookie = "timberx_admin_session";
const adminActorCookie = "timberx_admin_actor";
const adminRoleCookie = "timberx_admin_role";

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

function createSessionValue(account: AdminAccount) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

  return createHash("sha256")
    .update(`timberx-admin:${account.email}:${account.role}:${account.password}:${serviceKey}`)
    .digest("hex");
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

  if (!session) {
    return null;
  }

  return (
    getAdminAccounts().find(
      (account) => isUsablePassword(account.password) && safeEquals(session, createSessionValue(account)),
    ) ?? null
  );
}

export async function isAdminAuthenticated() {
  return Boolean(await getAuthenticatedAccount());
}

export async function isDirectorAuthenticated() {
  return (await getAuthenticatedAccount())?.role === "director";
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
    maxAge: 60 * 60 * 12,
  });
  cookieStore.set(adminActorCookie, encodeURIComponent(matchedAccount.name), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: 60 * 60 * 12,
  });
  cookieStore.set(adminRoleCookie, matchedAccount.role, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: 60 * 60 * 12,
  });

  return { ok: true as const, role: matchedAccount.role };
}

export async function clearAdminSession() {
  const cookieStore = await cookies();

  cookieStore.delete(adminSessionCookie);
  cookieStore.delete(adminActorCookie);
  cookieStore.delete(adminRoleCookie);
}
