import { notFound } from "next/navigation";
import Link from "next/link";
import { isDirectorAuthenticated } from "@/lib/admin/auth";
import { selectSupabaseRows } from "@/lib/lead-system/supabase-rest";
import { kyivTimeZone } from "@/lib/admin/kyiv-time";
import { PendingQuizzes } from "../pending-quizzes";

export const dynamic = "force-dynamic";
export const metadata = { title: "Діагностика квізів", robots: { index: false, follow: false } };

export default async function QuizDiagnostics() {
  if (!(await isDirectorAuthenticated())) notFound();
  const rows = await selectSupabaseRows({
    table: "quiz_attempts", select: "created_at,email_state,leads(public_id,product_interest)",
    rawFilters: { email_state: "in.(queued,requested,failed)" }, order: "created_at.desc", limit: 100,
  }).catch(() => null);
  return (
    <main className="min-h-screen bg-[#f6f5f1] p-5 text-[#20312b]">
      <div className="mx-auto max-w-4xl space-y-5">
        <Link className="underline" href="/admin/leads/">← До заявок</Link>
        <h1 className="text-2xl font-bold">Діагностика квізів</h1>
        <PendingQuizzes diagnostics />
        <h2 className="text-lg font-bold">Зареєстровані Email-заявки без підтвердження Leeloo</h2>
        <p>Останні 100 записів. Заявки вже в CRM. Стан передачі не підтверджує доставку листа.</p>
        {!rows ? <p role="alert">Помилка завантаження</p> : !rows.length ? <p>Звернень без підтвердження немає.</p> :
          rows.map(row => {
            const lead = row.leads as {public_id: string; product_interest: string};
            return <div key={lead.public_id} className="rounded-lg bg-white p-4">
              <Link className="font-bold underline" href={`/admin/leads/${lead.public_id}/`}>{lead.public_id}</Link>
              {" · "}{lead.product_interest} · {new Date(String(row.created_at)).toLocaleString("uk-UA",{timeZone:kyivTimeZone})}
              <p>{row.email_state === "failed" ? "Помилка передачі або невідома відповідь" : row.email_state === "queued" ? "Очікує передачі" : "Запит передано, очікуємо підтвердження"}</p>
            </div>;
          })}
      </div>
    </main>
  );
}
