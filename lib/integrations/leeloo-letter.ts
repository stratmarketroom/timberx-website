type LetterLink = { url: string; label?: string };

function escapeText(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll("{", "&#123;").replaceAll("}", "&#125;");
}

export function letterFields(subject: string, body: string, links: LetterLink[] = [], pack?: {url: string; until: string}) {
  if (!subject.trim() || /[\r\n]/.test(subject) || !body.trim()) {
    throw new Error("Заповніть тему й текст листа.");
  }
  const fields: Record<string, string> = { tx_letter_subject: escapeText(subject.trim()) };
  if (pack && (!/^https:\/\/(www\.)?timberx\.com\.ua\/files\/[\w-]{24}\/$/.test(pack.url) || !pack.until))
    throw new Error("Перевірте посилання й строк доступу до документів.");
  // Clear a previous recipient-specific bundle even for text-only mail.
  fields.tx_pack_display = pack ? "block" : "none";
  fields.tx_pack_url = pack?.url ?? "";
  fields.tx_pack_until = pack ? escapeText(pack.until) : "";
  const chunks = [""];
  for (const char of body.trim().replace(/\r\n?/g, "\n")) {
    const part = escapeText(char);
    if (chunks[chunks.length - 1].length + part.length > 255) chunks.push("");
    chunks[chunks.length - 1] += part;
  }
  if (chunks.length > 8) throw new Error("Скоротіть текст листа.");
  for (let i = 0; i < 8; i++) fields["tx_letter_body_" + (i + 1)] = chunks[i] ?? "";

  // Replace all slots on every send, including those from an earlier letter.
  const materials = links.filter(link => link.url.trim() || link.label?.trim());
  if (materials.length > 6) throw new Error("Додайте до шести посилань.");
  for (let i = 0; i < 6; i++) {
    const link = materials[i];
    let href = "", label = "";
    if (link) {
      const url = URL.parse(link.url.trim());
      if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password) {
        throw new Error("Перевірте адресу посилання.");
      }
      href = escapeText(url.href).replaceAll('"', "&quot;");
      label = escapeText(link.label?.trim() || url.hostname);
    }
    fields["tx_letter_url_" + (i + 1)] = href;
    fields["tx_letter_display_" + (i + 1)] = link ? "block" : "none";
    fields["tx_letter_label_" + (i + 1)] = label;
  }
  if (Object.values(fields).some(value => value.length > 255)) {
    throw new Error("Скоротіть тему, адресу або назву посилання.");
  }
  // Keep the keyword present even when clearing a previous value in Leeloo.
  return Object.entries(fields).map(([name, value]) => ({
    type: "KEYWORD" as const, name, value: value || "\u200b",
  }));
}
