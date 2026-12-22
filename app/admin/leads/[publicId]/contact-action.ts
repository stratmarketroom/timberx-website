"use server";
import { contactRpc } from "@/lib/admin/contact-preview";
export async function changeContacts(code: string, form: FormData) {
  const op = String(form.get("op"));
  if (!["hide", "restore", "primary", "recipients", "validate"].includes(op))
    return "Невідома дія";
  try {
    await contactRpc(code, {
      op,
      version: form.get("version") || null,
      target: form.get("target") || null,
      replacement: form.get("replacement") || null,
      primary: form.has("primary"),
      ids: form.getAll("ids"),
    });
    return "";
  } catch (e) {
    const reason = e instanceof Error ? e.message : "";
    return reason === "40001"
      ? "Контакти змінилися. Оновіть картку й повторіть вибір."
      : reason === "22023"
        ? "Перевірте вибір активних контактів."
        : "Дію не підтверджено. Оновіть сторінку та перевірте контакти.";
  }
}
