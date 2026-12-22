export type Attachment = {
  id: string;
  name: string;
  category: string;
  size: number;
  version: number;
};
export type Destination = { id: string; label: string; email: boolean };
export type Draft = {
  to: string[];
  files: string[];
  subject: string;
  body: string;
  messenger: string;
  links: string;
  days: number;
};
export const limit = 50_000_000;
export const allowed = [
  "drawing",
  "layout",
  "photo",
  "technical_task",
  "proposal",
  "contract",
  "invoice",
  "other",
];
export const kyiv = (time: number) =>
  new Date(time).toLocaleString("uk-UA", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Kyiv",
  });
export const sizeLabel = (bytes: number) =>
  (bytes / 1e6).toLocaleString("uk-UA", { maximumFractionDigits: 6 }) + " МБ";
export const describeFile = (f: Attachment) =>
  f.name + " · v" + f.version + " · " + sizeLabel(f.size);
export function transition(
  current: string,
  files: Attachment[],
  accepted: number,
) {
  return accepted > 0 &&
    files.some((f) => f.category === "proposal") &&
    ["new", "in_progress", "qualified", "no_response"].includes(current)
    ? "proposal_sent"
    : current;
}
export function reviewMessage(
  d: Draft,
  available: Attachment[],
  channels: Destination[],
) {
  const files = available.filter((f) => d.files.includes(f.id));
  const recipients = channels.filter((c) => d.to.includes(c.id));
  const email = recipients.some((r) => r.email),
    chat = recipients.some((r) => !r.email);
  const urls = d.links.trim() ? d.links.trim().split(/\s+/) : [];
  const bytes = files.reduce((n, f) => n + f.size, 0);
  let error = "";
  if (!recipients.length || recipients.length !== d.to.length)
    error = "Перевірте одержувачів. Виберіть доступні канали.";
  else if (
    (email && (!d.subject.trim() || !d.body.trim())) ||
    (chat && !d.messenger.trim())
  )
    error = "Заповніть тему й текст для вибраних каналів.";
  else if (
    files.length !== d.files.length ||
    files.some(
      (f) =>
        !allowed.includes(f.category) ||
        !Number.isSafeInteger(f.size) ||
        f.size <= 0,
    )
  )
    error = "Перевірте склад комплекту. Один із файлів недоступний.";
  else if (bytes > limit)
    error =
      "Понад 50 МБ. Зніміть вибір зайвих файлів і додайте зовнішнє посилання.";
  else if (![1, 3, 7, 14, 30].includes(d.days))
    error = "Оберіть строк доступу.";
  else if (
    urls.length + Number(!!files.length) > 6 ||
    urls.some((x) => {
      try {
        const u = new URL(x);
        return (
          !/^https:\/\//i.test(x) ||
          u.protocol !== "https:" ||
          !u.hostname ||
          !!u.username ||
          !!u.password
        );
      } catch {
        return true;
      }
    })
  )
    error =
      "Дозволено до шести HTTPS-посилань разом із комплектом, без логінів і паролів.";
  return { files, recipients, urls, bytes, email, chat, error };
}
const escapeText = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function letterHtml(
  template: string,
  d: Draft,
  urls: string[],
  until: string,
  packUrl: string,
  preview = false,
) {
  const address = escapeText(packUrl);
  const extras =
    (until && address
      ? `<a target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#ffae52;color:#192336;padding:14px 18px;font-weight:bold;text-decoration:none" href="${address}">Переглянути документи</a>
        <p style="margin:14px 0 4px;font:14px/21px Arial,sans-serif;color:#505967">Якщо кнопка не працює, скопіюйте це посилання й відкрийте його в браузері.</p>
        <a target="_blank" rel="noopener noreferrer" style="display:block;font:14px/21px Arial,sans-serif;color:#245681;text-decoration:underline;word-break:break-all;overflow-wrap:anywhere" href="${address}">${address}</a>
        <p style="margin:10px 0 0;font:14px/21px Arial,sans-serif">Доступ до ${escapeText(until)} за Києвом</p>`
      : "") +
    urls
      .map(
        (u) =>
          '<p><a target="_blank" rel="noopener noreferrer" href="' +
          escapeText(u) +
          '">' +
          escapeText(u) +
          "</a></p>",
      )
      .join("");
  const renderedExtras = preview
    ? extras.replace(/ href="[^"]*"/g, ' aria-disabled="true"')
    : extras;
  return template.replace(
    /\{tx_letter_(subject|body|extras)\}/g,
    (_, key: string) =>
      key === "subject"
        ? escapeText(d.subject)
        : key === "body"
          ? escapeText(d.body)
          : renderedExtras,
  );
}
