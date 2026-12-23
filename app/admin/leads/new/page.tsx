import type { Metadata } from "next";
import Link from "next/link";
import { crmOwners, canViewCardPilot, isAdminAuthenticated, isAdminConfigured } from "@/lib/admin/auth";
import { loginAdmin, logoutAdmin } from "../actions";
import { ManualLeadForm } from "./manual-lead-form";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = {
  title: "Нова заявка | TimberX Admin",
  alternates: { canonical: "/admin/leads/new" },
  robots: { index: false, follow: false },
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function LoginPanel({ reason }: { reason?: string }) {
  const message =
    reason === "missing"
      ? "Додайте TIMBERX_ADMIN_PASSWORD або ADMIN_PASSWORD в env."
      : reason === "invalid"
        ? "Email або пароль не підійшли. Спробуйте ще раз."
        : reason === "limited"
          ? "Забагато невдалих спроб. Зачекайте 30 хвилин і спробуйте знову."
          : null;

  return (
    <main className="min-h-screen bg-[#F6F1EA] px-4 py-10 text-[#25201A]">
      <section className="mx-auto mt-16 w-full max-w-[28rem] rounded-[12px] border border-[#E1D7C8] bg-white p-6 shadow-[0_20px_70px_rgba(80,62,43,0.12)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">TimberX Admin</p>
        <h1 className="mt-3 text-2xl font-bold">Вхід до адмінки</h1>
        <form action={loginAdmin} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A8176]">Email</span>
            <input name="email" type="email" required autoComplete="email" placeholder="name@example.com" className="mt-2 h-12 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-base font-semibold text-[#25201A] outline-none transition placeholder:text-[#9A9288] focus:border-[#F2994A]/70" />
          </label>
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A8176]">Пароль</span>
            <input name="password" type="password" required autoComplete="current-password" className="mt-2 h-12 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-base font-semibold text-[#25201A] outline-none transition focus:border-[#F2994A]/70" />
          </label>
          {message ? <p className="rounded-[9px] border border-[#F2994A]/25 bg-[#FFF0DF] px-3 py-2 text-sm leading-6 text-[#8B4B13]">{message}</p> : null}
          <button type="submit" className="h-12 w-full rounded-[9px] bg-[#F2994A] px-4 text-base font-bold text-[#25170B] transition hover:bg-[#de8232]">Увійти</button>
        </form>
      </section>
    </main>
  );
}

function AdminSetupPanel() {
  return (
    <main className="min-h-screen bg-[#F6F1EA] px-4 py-10 text-[#25201A]">
      <section className="mx-auto mt-16 w-full max-w-[34rem] rounded-[12px] border border-[#F2994A]/30 bg-white p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">Потрібне налаштування</p>
        <h1 className="mt-3 text-2xl font-bold">Адмін-пароль не заданий</h1>
        <p className="mt-4 text-sm leading-7 text-[#6F675E]">Додайте TIMBERX_ADMIN_PASSWORD або ADMIN_PASSWORD у .env.local та Vercel env.</p>
      </section>
    </main>
  );
}

export default async function NewAdminLeadPage({ searchParams }: PageProps) {
  const rawSearchParams = (await searchParams) ?? {};
  const authReason = firstValue(rawSearchParams.auth);

  if (!isAdminConfigured()) return <AdminSetupPanel />;
  if (!(await isAdminAuthenticated())) return <LoginPanel reason={authReason} />;

  return (
    <main className="min-h-screen bg-[#F6F1EA] px-4 py-6 text-[#25201A] md:px-6 lg:px-8">
      <div className="mx-auto max-w-[72rem]">
        <header className="flex flex-col gap-4 border-b border-[#E1D7C8] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Link href="/admin/leads" className="text-base font-semibold text-[#6F675E] transition hover:text-[#A95815]">← До списку заявок</Link>
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">TimberX Admin</p>
            <h1 className="mt-2 text-4xl font-bold tracking-normal">Нова заявка</h1>
            <p className="mt-2 max-w-3xl text-lg leading-8 text-[#6F675E]">Спочатку перевірте клієнта за контактами, потім зафіксуйте поточний стан заявки.</p>
          </div>
          <form action={logoutAdmin}>
            <button type="submit" className="h-12 rounded-[9px] border border-[#D8CFC2] bg-white px-5 text-lg font-semibold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815]">Вийти</button>
          </form>
        </header>
        <div className="mt-5"><ManualLeadForm owners={process.env.TIMBERX_CRM_SIMPLE_LIST==="1" && await canViewCardPilot()?crmOwners():[]} /></div>
      </div>
    </main>
  );
}
