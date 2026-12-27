export function glulamTitle(cta: unknown) {
  switch (cta) {
    case "glulam_hero": return "Надіслати проєкт · перший екран";
    case "glulam_production": return "Надіслати проєкт · виробництво";
    case "glulam_header": return "Звернення з шапки сайту";
    case "glulam_mobile": return "Звернення з мобільного меню";
    default: return "Анкета на прорахунок";
  }
}

export function glulamDetails(data: Record<string, unknown>) {
  return [data.submitted_name, data.submitted_phone, data.location, data.scale, data.timeline]
    .filter(value => typeof value === "string" && value.trim()).join(" · ");
}
