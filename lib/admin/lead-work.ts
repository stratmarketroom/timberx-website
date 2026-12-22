import "server-only";
import { canViewCardPilot, localCardDemoEnabled, getAdminActorName } from "./auth";
import { kyivTimeZone } from "./kyiv-time";

// Enforce the same scope on page reads and each server action.
// The read-only pilot and local demo switches alone never authorize pilot writes.
export async function workEnabled() {
  if (process.env.TIMBERX_CRM_CARD_PILOT === "1") {
    return process.env.TIMBERX_CRM_PILOT_WORK === "1" && await canViewCardPilot();
  }
  return (
    localCardDemoEnabled() &&
    process.env.TIMBERX_CRM_TASKS === "1" &&
    [
      "http://127.0.0.1:3482",
      "http://127.0.0.1:3484",
      "http://127.0.0.1:3486",
      "http://127.0.0.1:3490",
    ].includes(process.env.NEXT_PUBLIC_SUPABASE_URL || "")
  );
}
const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: kyivTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const stamp = (v: unknown) =>
  clock.format(new Date(String(v))).replace(" ", "T");
export async function workSummary(rows: Record<string, unknown>[]) {
  const seen = new Set<string>();
  const pin = rows.find((x) => !x.task_id);
  const names: Record<string, string> = {
    pin: "Закріплено домовленість",
    unpin: "Відкріплено домовленість",
    create: "Додано",
    edit: "Змінено",
    finish: "Виконано",
  };
  return {
    actor: await getAdminActorName(),
    pin: String(pin?.note_id || ""),
    version: String(pin?.id || ""),
    tasks: rows
      .filter((r) => {
        const key = String(r.task_id);
        if (!r.task_id || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((r) => ({
        id: String(r.task_id),
        version: String(r.id),
        title: String(r.title),
        owner: String(r.owner_name),
        due: stamp(r.due_at),
        done: r.kind === "finish",
      }))
      .sort((a, b) => a.due.localeCompare(b.due)),
    log: rows.map((r) => ({
      label: [names[String(r.kind)], r.title, r.actor]
        .filter(Boolean)
        .join(" · "),
      time: stamp(r.created_at).replace("T", " "),
    })),
  };
}
