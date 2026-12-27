export function contactTitleByCta(cta: unknown) {
  switch (cta) {
    case "frame_community": return "Завдання для громади";
    case "frame_individual": return "Індивідуальний проєкт";
    case "frame_drawings": return "Креслення й технічне завдання";
    case "frame_price": return "Комерційна пропозиція";
    case "frame_estimate": return "Розрахунок домокомплекту";
    case "glulam_hero": return "Надіслати проєкт · перший екран";
    case "glulam_production": return "Надіслати проєкт · виробництво";
    case "typical_project_estimate": return "Прорахунок типового проєкту";
    case "frame_header":
    case "modular_header":
    case "glulam_header": return "Звернення з шапки сайту";
    case "frame_mobile":
    case "modular_mobile":
    case "glulam_mobile": return "Звернення з мобільного меню";
    default: return "Анкета на прорахунок";
  }
}

export function contactDetails(data: Record<string, unknown>) {
  return [data.project_title, data.submitted_name, data.submitted_phone, data.location, data.scale, data.timeline]
    .filter(value => typeof value === "string" && value.trim()).join(" · ");
}
