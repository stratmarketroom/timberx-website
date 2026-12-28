export function contactTitleByCta(cta: unknown) {
  switch (cta) {
    case "factory_hero": return "Надіслати креслення · заводи, перший екран";
    case "factory_materials": return "Надіслати креслення · заводи, матеріал";
    case "factory_economics": return "Надіслати креслення · заводи, строки й бюджет";
    case "factory_estimate": return "Надіслати креслення · заводи, розрахунок";
    case "factory_quiz": return "Анкета · заводи та виробництва";
    case "crew_hero": return "Надіслати проєкт · бригади, перший екран";
    case "crew_kit": return "Надіслати проєкт · бригади, комплектація";
    case "crew_economics": return "Надіслати проєкт · бригади, строки";
    case "crew_estimate": return "Надіслати проєкт · бригади, розрахунок";
    case "crew_quiz": return "Анкета · бригади";
    case "community_hero": return "Надіслати запит · громади, перший екран";
    case "community_kit": return "Надіслати запит · громади, комплектація";
    case "community_economics": return "Надіслати запит · громади, строки";
    case "community_estimate": return "Надіслати запит · громади, розрахунок";
    case "community_quiz": return "Анкета · громади";
    case "builders_hero": return "Надіслати проєкт · будівельні компанії, перший екран";
    case "builders_economics": return "Надіслати проєкт · будівельні компанії, строки й бюджет";
    case "builders_estimate": return "Надіслати проєкт · будівельні компанії, розрахунок";
    case "builders_quiz": return "Анкета · будівельні компанії";
    case "general_header": return "Загальне звернення з шапки сайту";
    case "general_mobile": return "Загальне звернення з мобільного меню";
    case "contacts_channels": return "Звернення зі сторінки контактів";
    case "production_hero": return "Надіслати проєкт · виробництво, перший екран";
    case "production_project": return "Надіслати проєкт · виробництво";
    case "home_email": return "Email · головна";
    case "footer_email": return "Email · нижня частина сайту";
    case "contacts_email": return "Email · контакти";
    case "contacts_email_button": return "Написати на email · контакти";
    case "frame_community": return "Завдання для громади";
    case "frame_individual": return "Індивідуальний проєкт";
    case "frame_drawings": return "Креслення й технічне завдання";
    case "frame_price": return "Комерційна пропозиція";
    case "frame_estimate": return "Розрахунок домокомплекту";
    case "glulam_hero": return "Надіслати проєкт · перший екран";
    case "glulam_production": return "Надіслати проєкт · виробництво";
    case "typical_project_estimate": return "Прорахунок типового проєкту";
    case "truss_header":
    case "frame_header":
    case "modular_header":
    case "glulam_header": return "Звернення з шапки сайту";
    case "truss_mobile":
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
