export type ChatAccount = {
  id: string;
  channel: string;
  recipient: string;
  fallback: string;
};
export type ChatEntry = {
  id: string;
  account: string;
  project: string;
  author: string;
  incoming: boolean;
  body: string;
  time: string;
  status: string;
  unread: boolean;
};
export type ChatCommand = {
  op: "send" | "incoming" | "assign" | "status" | "read";
  account: string;
  id: string;
  body?: string;
  status?: string;
  ids?: string[];
};
export const delivered = "Доставлено",
  failed = "Не доставлено",
  accepted = "Передано в Leeloo",
  refused = "Відмова передачі";
export const isChatChannel = (type: string) =>
  !!type.trim() &&
  !["email", "e-mail", "phone", "sms"].includes(type.trim().toLowerCase());
export const chatKey = (account: string, id: string) =>
  JSON.stringify([account, id]);
export function uniqueMessages<
  T extends {
    account_id: unknown;
    external_message_id: unknown;
    lead_id: unknown;
  },
>(rows: T[]) {
  const seen = new Map<string, T>();
  for (const row of rows) {
    const key = chatKey(
      String(row.account_id),
      String(row.external_message_id),
    );
    const existing = seen.get(key);
    if (!existing) seen.set(key, row);
    else if (!existing.lead_id && row.lead_id)
      seen.set(key, { ...existing, lead_id: row.lead_id });
  }
  return [...seen.values()];
}
export function chatDecision(
  d: ChatCommand,
  current?: { status?: string; direction: string; lead_id?: string | null },
) {
  if (!d.id || typeof d.id !== "string" || d.id.length > 120)
    throw Error("Некоректний номер повідомлення.");
  if (
    d.op === "assign" &&
    current?.direction === "incoming" &&
    !current.lead_id
  )
    return "assign";
  if (
    d.op === "status" &&
    current?.direction === "outgoing" &&
    current.status === accepted &&
    [delivered, failed].includes(d.status || "")
  )
    return "status";
  if (d.op === "incoming" || d.op === "send") {
    if (current) return "duplicate";
    if (typeof d.body !== "string" || !d.body.trim() || d.body.length > 2000)
      throw Error("Введіть від 1 до 2000 символів.");
    return "create";
  }
  throw Error("Стан повідомлення змінився. Оновіть картку.");
}
