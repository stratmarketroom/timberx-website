import "server-only";
import { selectSupabaseRows } from "@/lib/lead-system/supabase-rest";
import { kyivTimeZone } from "@/lib/admin/kyiv-time";

const date = new Intl.DateTimeFormat("uk-UA", {
  timeZone: kyivTimeZone, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
});

function loadPendingQuizzes() {
  const now = Date.now();
  return selectSupabaseRows({
    table: "quiz_attempts",
    select: "created_at,details",
    rawFilters: {
      lead_id: "is.null",
      and: `(created_at.lt.${new Date(now - 120000).toISOString()},created_at.gt.${new Date(now - 7 * 86400000).toISOString()})`,
    },
    order: "created_at.desc",
    limit: 101,
  });
}

export async function PendingQuizzes() {
  if (process.env.TIMBERX_QUIZ_CONFIRM !== "1") return null;
  const rows = await loadPendingQuizzes().catch(() => null);
  if (!rows) return <p role="alert" className="mb-4 p-3 bg-amber-50">Не вдалося перевірити квізи без підтвердження. Оновіть сторінку.</p>;
  if (!rows.length) return null;
  return (
    <details className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-stone-900">
      <summary className="cursor-pointer font-semibold">Квізи без підтвердження Leeloo · {rows.length > 100 ? "100+" : rows.length}</summary>
      <p className="my-3">Останні 7 днів, від двох хвилин після квізу. Клієнт міг не завершити вибір каналу. Контакти не перевірені. Перед зв’язком оновіть сторінку та перевірте наявні заявки.</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {rows.slice(0,100).map(({ created_at, details }, i) => {
          const d = details as Record<string, string | null>;
          const contact = [d.name, d.phone, d.recoveryEmail].filter(Boolean).join(" · ");
          return (
            <li key={i} className="rounded-md border border-amber-200 bg-white p-3 [overflow-wrap:anywhere]">
              <strong>{date.format(new Date(String(created_at)))} · {d.productInterest}</strong>
              <p>{[d.projectTitle, d.scale, d.location, d.timeline].filter(Boolean).join(" · ")}</p>
              <p className="font-semibold">{contact} {!d.phone && !d.recoveryEmail && "Контакт не залишено"}</p>
              <p className="text-xs text-stone-600">{[d.sourcePage, d.sourceCta, d.utmSource, d.utmCampaign].filter(Boolean).join(" · ")}</p>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
