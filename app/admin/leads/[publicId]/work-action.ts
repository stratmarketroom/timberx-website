"use server";
import { listCode } from "@/lib/admin/list-code";
import { isAdminAuthenticated, getAdminActorName } from "@/lib/admin/auth";
import { workEnabled } from "@/lib/admin/lead-work";
export async function saveWork(code: string, data: FormData) {
  if (
    !(await workEnabled()) ||
    !(await isAdminAuthenticated()) ||
    !listCode(code)
  )
    return "Доступ закритий. Увійдіть знову.";
  const read = (k: string) => String(data.get(k) || "").trim();
  const op = read("op"),
    target = read("target") || null,
    version = read("version") || null;
  const title = read("title"),
    owner = read("owner"),
    due = read("due"),
    body = read("body");
  if (
    !["create", "edit", "finish", "pin", "unpin", "note", "agreement"].includes(
      op,
    )
  )
    return "Невідома дія";
  if (
    ["create", "edit"].includes(op) &&
    (!title || !owner || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(due))
  )
    return "Вкажіть завдання, відповідального і строк.";
  if (["note", "agreement"].includes(op) && !body)
    return "Введіть текст нотатки.";
  if (body.length > 4000) return "Нотатка може містити до 4000 символів.";
  if (title.length > 300 || owner.length > 120)
    return "Скоротіть завдання до 300 символів, а ім’я відповідального до 120.";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return "Доступ не налаштовано";
  try {
    const result = await fetch(
      process.env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/rpc/save_lead_work",
      {
        method: "POST",
        redirect: "error",
        headers: {
          apikey: key,
          authorization: "Bearer " + key,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          p_code: code,
          p_actor: await getAdminActorName(),
          p_data: { op, target, version, title, owner, due, body },
        }),
      },
    );
    if (result.ok) return "";
    const error = await result.json();
    if (error.code === "22007")
      return "Цей час у Києві пропущений або повторюється при зміні годинника. Виберіть інший час.";
    if (error.code === "40001") return "Запис уже змінився. Оновіть сторінку.";
  } catch {}
  return "Збереження не підтверджено. Оновіть сторінку й перевірте результат.";
}
