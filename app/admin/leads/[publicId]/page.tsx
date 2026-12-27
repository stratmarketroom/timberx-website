import { contactDetails, contactTitleByCta } from "@/lib/admin/product-contact";
import { SplitContact } from "../linking/frame-contact";
import { getLeadPreview } from "@/lib/admin/lead-preview";
import { LeadPreviewCard } from "./lead-preview-card";
import { kyivTimeZone } from "@/lib/admin/kyiv-time";
import type { Metadata } from "next";
import { BusinessLetter } from "@/components/admin/business-letter";
import { FileBundle } from "@/components/admin/file-bundle";
import { FileGuard } from "@/components/admin/file-guard";
import { ContactLetter } from "@/components/admin/contact-letter";
import { editContactAction } from "./actions";
import { bundleMembers, contactKey, contactTitle, primaryConflicts } from "@/lib/admin/working-card";
import { shareableCategories } from "@/lib/admin/upload-batch";
import { revokeBundleAction } from "./actions";
import { DocumentRecipients } from "@/components/admin/document-recipients";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cardIsDefault, canViewCardPilot, localCardDemoEnabled, isAdminAuthenticated, isAdminConfigured } from "@/lib/admin/auth";
import { CopyLinkButton } from "@/components/admin/copy-link-button";
import { LeadFileUploadForm } from "@/components/admin/lead-file-upload-form";
import { getProductDirectionLabel } from "@/lib/product-catalog";
import {
  archiveReasonLabels,
  getAdminLeadDetails,
  type AdminContact,
  type AdminLeadDetails,
  type AdminLeadEvent,
} from "@/lib/admin/leads";
import { syncAdminLeadChatHistory } from "@/lib/integrations/leeloo-chat-sync";
import { LeadProductFields } from "./lead-product-fields";
import { loginAdmin, logoutAdmin, setLeadArchivedAction } from "../actions";
import {
  addContactAction,
  createFileShareAction,
  addNoteAction,
  updateClientAction,
  updateLeadAction,
  linkLeelooChatAction,
  revokeFileShareAction,
  sendFileShareAction,
  syncLeelooChatAction,
  syncLeelooDealAction,
} from "./actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type PageProps = {
  params: Promise<{ publicId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

type LeadDetailMessages = {
  saved?: string;
  bundleIds?: string;
  archiveError?: string;
  archiveOpen?: boolean;
  uploadError?: string;
  integrationError?: string;
  shareError?: string;
  sendError?: string;
};

const statusLabels: Record<string, string> = {
  new: "Нова",
  in_progress: "В роботі",
  qualified: "Кваліфікована",
  proposal_sent: "КП відправлено",
  won: "Виграна",
  lost: "Втрачена",
  no_response: "Без відповіді",
  spam: "Спам",
};

const priorityLabels: Record<string, string> = {
  hot: "Гаряча",
  warm: "Тепла",
  cold: "Холодна",
};

const channelLabels: Record<string, string> = {
  site: "Сайт",
  telegram: "Telegram",
  viber: "Viber",
  phone: "Телефон",
  email: "Email",
  whatsapp: "WhatsApp",
  admin: "Вручну",
};

const fileCategoryLabels: Record<string, string> = {
  drawing: "Креслення",
  layout: "Планування",
  photo: "Фото",
  technical_task: "ТЗ",
  proposal: "КП",
  contract: "Договір",
  invoice: "Рахунок",
  internal_calculation: "Внутрішній прорахунок",
  other: "Інше",
};
const clientShareFileCategories = new Set([
  "drawing",
  "layout",
  "photo",
  "technical_task",
  "proposal",
  "contract",
  "invoice",
  "other",
]);

function defaultDocumentEmailSubject(fileCategory: string, projectTitle: string | null) {
  const subject =
    {
      contract: "Договір TimberX",
      invoice: "Рахунок TimberX",
      drawing: "Креслення TimberX",
      layout: "Планування TimberX",
      photo: "Фото TimberX",
      technical_task: "Технічне завдання TimberX",
    }[fileCategory] ?? "Документ TimberX";

  return projectTitle ? `${subject} щодо проєкту «${projectTitle}»` : subject;
}

function defaultDocumentEmailNote(fileCategory: string) {
  if (fileCategory === "contract") {
    return "Надсилаємо договір TimberX.";
  }

  if (fileCategory === "invoice") {
    return "Надсилаємо рахунок TimberX.";
  }

  if (fileCategory === "drawing") {
    return "Надсилаємо креслення TimberX.";
  }

  if (fileCategory === "layout") {
    return "Надсилаємо планування TimberX.";
  }

  if (fileCategory === "photo") {
    return "Надсилаємо фото TimberX.";
  }

  if (fileCategory === "technical_task") {
    return "Надсилаємо технічне завдання TimberX.";
  }

  return "Надсилаємо документ TimberX.";
}

const clientTypeLabels: Record<string, string> = {
  developer: "Девелопер",
  builder: "Забудовник",
  general_contractor: "Генпідрядник",
  community: "Громада",
  architect: "Архітектор",
  private_client: "Приватний клієнт",
  business: "Бізнес",
  other: "Інше",
  unknown: "Не визначено",
};

const relationshipStatusLabels: Record<string, string> = {
  regular: "Звичайний",
  returning: "Постійний клієнт",
  partner: "Партнер",
  dealer: "Дилер",
  vip: "VIP",
  other: "Інше",
};

const sourceKindLabels: Record<string, string> = {
  call: "Дзвінок",
  meeting: "Зустріч",
  conference: "Конференція",
  referral: "Рекомендація",
  personal: "Особистий контакт",
  old_client: "Старий клієнт",
  other: "Інше",
};

const currencyLabels: Record<string, string> = {
  UAH: "UA",
  EUR: "€",
  USD: "$",
};

const currencyOptionLabels: Record<string, string> = {
  UAH: "UA - грн",
  EUR: "€ - євро",
  USD: "$ - долар",
};

const specialTermsUnitLabels: Record<string, string> = {
  percent: "% - відсотки",
  ...currencyOptionLabels,
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { publicId } = await params;

  return {
    title: `${publicId} | TimberX Admin`,
    alternates: {
      canonical: `/admin/leads/${publicId}`,
    },
    robots: {
      index: false,
      follow: false,
    },
  };
}

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: kyivTimeZone,
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatFileSize(value: number | null) {
  if (!value) {
    return "Розмір не вказано";
  }

  if (value < 1024 * 1024) {
    return `${Math.round(value / 1024)} KB`;
  }

  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function formatMoney(amount: number | null, currency: string | null) {
  if (amount === null) {
    return "Не вказано";
  }

  return new Intl.NumberFormat("uk-UA", {
    maximumFractionDigits: 2,
  }).format(amount) + ` ${currencyLabels[currency ?? "UAH"] ?? "UA"}`;
}

function formatSpecialTerms(value: number | null, unit: string | null) {
  if (value === null) {
    return "Не вказано";
  }

  const formattedValue = new Intl.NumberFormat("uk-UA", {
    maximumFractionDigits: 2,
  }).format(value);

  return unit === "percent"
    ? `${formattedValue} %`
    : `${formattedValue} ${currencyLabels[unit ?? "UAH"] ?? unit ?? "UA"}`;
}

function formatAdminActor(value: string | null | undefined) {
  if (!value || value === "manager" || value === "admin") {
    return "Менеджер";
  }

  if (value === "client") {
    return "Клієнт";
  }

  return value;
}

function labelFromMap(map: Record<string, string>, value: string | null | undefined) {
  if (!value) {
    return "Не вказано";
  }

  return map[value] ?? value;
}

function valueOrEmpty(value: string | null | undefined) {
  return value || "Не вказано";
}

function savedMessage(value: string | undefined) {
  switch (value) {
    case "lead":
      return "Заявку оновлено.";
    case "manual_created":
      return "Заявку створено разом із новим клієнтом.";
    case "manual_reused":
      return "Заявку додано до вже наявного клієнта без створення дубля.";
    case "client":
      return "Дані клієнта оновлено.";
    case "note":
      return "Нотатку додано.";
    case "contact":
      return "Контакт додано.";
    case "file":
      return "Файл додано.";
    case "files":
      return "Вибрані файли додано.";
    case "leeloo":
      return "Чат Leeloo прив'язано до клієнта.";
    case "leeloo_synced":
      return "Історію листування з Leeloo оновлено.";
    case "leeloo_deal_synced":
      return "План і етап угоди синхронізовано з Leeloo.";
    case "share":
      return "Захищене посилання створено. Його можна скопіювати та надіслати клієнту.";
    case "share_revoked":
      return "Посилання відкликано. Клієнт більше не зможе відкрити документ.";
    case "file_sent":
      return "Повідомлення передано в Leeloo.";
    case "telegram-linked":
      return "Telegram-повідомлення прив'язано до цієї заявки.";
    case "archived":
      return "Заявку переміщено в архів. Дані, історію та результат синхронізації з Leeloo збережено.";
    case "archived_no_chat":
      return "Заявку переміщено в архів. Чат Leeloo не прив’язаний, тому змінювати угоду в Leeloo не потрібно.";
    case "archived_sync_failed":
      return "Заявку переміщено в архів, але статус Leeloo не вдалося оновити. Помилку записано в історію для повторної синхронізації.";
    case "restored":
      return "Заявку повернено в роботу.";
    default:
      return null;
  }
}

function archiveErrorMessage(value: string | undefined) {
  switch (value) {
    case "won":
      return "Для виграної заявки доступні лише причини «Завершена угода» або «Тимчасово прибрано». Щоб позначити її втраченою, спочатку свідомо змініть статус заявки.";
    case "reason":
      return "Оберіть коректну причину архівації.";
    default:
      return null;
  }
}

function archiveReasonLabel(value: string | null) {
  if (!value || !(value in archiveReasonLabels)) {
    return null;
  }

  return archiveReasonLabels[value as keyof typeof archiveReasonLabels];
}

function sendErrorMessage(value: string | undefined) {
  switch (value) {
    case "recipient":
      return "Перевірте актуальний список одержувачів і позначте потрібні канали. Для повторного надсилання потрібне підтвердження.";
    case "batch":
      return "Частину повідомлень не вдалося передати в Leeloo.";
    case "skipped":
      return "Не всі документи вдалося передати в Leeloo. Текстові сповіщення не надсилалися.";
    case "plain":
      return "У режимі «Тільки текст» введіть повідомлення без посилання на документ.";
    case "chat_missing":
      return "Спочатку прив’яжіть до клієнта конкретний чат Leeloo.";
    case "share_inactive":
      return "Посилання вже неактивне. Створіть нове перед надсиланням.";
    case "link_missing":
      return "Текст повідомлення має містити захищене посилання на документ.";
    case "message_required":
      return "Додайте текст повідомлення для клієнта.";
    case "leeloo_failed":
      return "Leeloo не підтвердив надсилання. Повідомлення позначено як невдале, його можна повторити.";
    case "unknown":
      return "Не вдалося надіслати документ. Перевірте дані та спробуйте ще раз.";
    default:
      return null;
  }
}

function shareErrorMessage(value: string | undefined) {
  switch (value) {
    case "category":
      return "Клієнтське посилання можна створити лише для КП, договору або рахунку.";
    case "duration":
      return "Оберіть дозволений строк дії посилання.";
    case "not_found":
      return "Файл або заявка не знайдені. Оновіть сторінку та спробуйте ще раз.";
    case "database":
      return "Не вдалося записати посилання в базу. Перевіримо таблицю захищених посилань.";
    case "unknown":
      return "Не вдалося змінити доступ до документа. Спробуйте ще раз.";
    default:
      return null;
  }
}

function integrationErrorMessage(value: string | undefined) {
  switch (value) {
    case "invalid_url":
      return "Вставте повне посилання на конкретний чат із розділу «Чати» в Leeloo.";
    case "already_linked":
      return "Цей чат Leeloo вже прив'язаний до іншого клієнта. Автоматичне перепризначення заблоковано.";
    case "owner_mismatch":
      return "Посилання не відповідає власнику каналу в Leeloo. Скопіюйте його ще раз із потрібного чату.";
    case "chat_partial":
      return "Історію оновлено частково. Перевірте останні повідомлення та вкладення в Leeloo.";
    case "chat_unavailable":
      return "Не вдалося оновити жоден канал. Показано збережену історію.";
    case "leeloo_unavailable":
      return "Leeloo зараз не підтвердив чат. Спробуйте ще раз за хвилину.";
    case "deal_sync_failed":
      return "Не вдалося синхронізувати план або етап угоди з Leeloo. Дані CRM збережені; перевірте подію помилки в активності.";
    case "unknown":
      return "Не вдалося прив'язати чат Leeloo. Перевірте посилання та повторіть спробу.";
    default:
      return null;
  }
}

function uploadErrorMessage(value: string | undefined) {
  switch (value) {
    case "too_large":
      return "Ліміт для всіх вибраних файлів разом — 50 МБ. Для більших матеріалів додайте посилання до листа.";
    case "format":
      return "Формат файла не підтримується. Дозволені PDF, зображення, Word, Excel, DWG/DXF, архіви та TXT.";
    case "required":
      return "Оберіть файл для завантаження.";
    case "storage":
      return "Не вдалося зберегти файл у сховище. Перевіримо налаштування Supabase Storage.";
    case "database":
      return "Файл завантажився у сховище, але не вдалося записати його в базу. Перевіримо таблицю lead_files.";
    case "network":
      return "Не вдалося з’єднатися зі сховищем. Спробуйте ще раз за хвилину.";
    case "lead_not_found":
      return "Не знайшла заявку для прикріплення файла. Оновіть сторінку і спробуйте ще раз.";
    case "unknown":
      return "Не вдалося завантажити файл. Спробуйте ще раз або оберіть інший файл.";
    default:
      return null;
  }
}

function getContactHref(contact: AdminContact) {
  if (contact.type === "telegram") {
    const username =
      contact.value.startsWith("@") ? contact.value.slice(1) : contact.label?.match(/@([A-Za-z0-9_]+)/)?.[1];

    return username ? `https://t.me/${username}` : null;
  }

  if (contact.type === "phone") {
    return `tel:${contact.value}`;
  }

  if (contact.type === "viber") {
    return `viber://chat?number=${encodeURIComponent(contact.value)}`;
  }

  if (contact.type === "whatsapp") {
    return `https://wa.me/${contact.value.replace(/\D/g, "")}`;
  }


  return null;
}

function contactActionLabel(contact: AdminContact) {
  switch (contact.type) {
    case "phone":
      return "Подзвонити";
    case "telegram":
      return "Telegram";
    case "email":
      return "Email";
    case "viber":
      return "Viber";
    case "whatsapp":
      return "WhatsApp";
    default:
      return contact.type;
  }
}

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "new"
      ? "border-[#F2994A]/45 bg-[#FFF0DF] text-[#A95815]"
      : status === "won"
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : status === "lost" || status === "spam"
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-[#DDD3C5] bg-white text-[#5F5A54]";

  return (
    <span className={`inline-flex min-h-8 items-center rounded-[8px] border px-2.5 text-xs font-semibold ${tone}`}>
      {labelFromMap(statusLabels, status)}
    </span>
  );
}

function PriorityBadge({ priority }: { priority: string }) {
  const tone =
    priority === "hot"
      ? "bg-[#F2994A] text-[#25170B]"
      : priority === "cold"
        ? "border border-[#DDD3C5] bg-white text-[#817970]"
        : "border border-[#F2994A]/35 bg-[#FFF0DF] text-[#A95815]";

  return (
    <span className={`inline-flex min-h-8 items-center rounded-[8px] px-2.5 text-xs font-bold ${tone}`}>
      {labelFromMap(priorityLabels, priority)}
    </span>
  );
}

function LoginPanel({ reason, returnTo }: { reason?: string; returnTo?: string }) {
  const message =
    reason === "missing"
      ? "Додайте TIMBERX_ADMIN_PASSWORD або ADMIN_PASSWORD в env."
      : reason === "invalid"
        ? "Email або пароль не підійшли. Спробуйте ще раз."
        : reason === "limited"
          ? "Забагато невдалих спроб. Зачекайте 30 хвилин і спробуйте знову."
        : null;

  return (
    <main className="min-h-screen bg-[#F6F1EA] px-4 py-10 text-[#25201A]">
      <section className="mx-auto mt-16 w-full max-w-[28rem] rounded-[12px] border border-[#E1D7C8] bg-white p-6 shadow-[0_20px_70px_rgba(80,62,43,0.12)]">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">
          TimberX Admin
        </p>
        <h1 className="mt-3 text-2xl font-bold">Вхід до заявки</h1>
        <form action={loginAdmin} className="mt-6 space-y-4">
          {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A8176]">
              Email
            </span>
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="name@example.com"
              className="mt-2 h-12 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-base font-semibold text-[#25201A] outline-none transition placeholder:text-[#9A9288] focus:border-[#F2994A]/70"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8A8176]">
              Пароль
            </span>
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="mt-2 h-12 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-base font-semibold text-[#25201A] outline-none transition placeholder:text-[#9A9288] focus:border-[#F2994A]/70"
            />
          </label>
          {message ? (
            <p className="rounded-[9px] border border-[#F2994A]/25 bg-[#FFF0DF] px-3 py-2 text-sm leading-6 text-[#8B4B13]">
              {message}
            </p>
          ) : null}
          <button
            type="submit"
            className="h-12 w-full rounded-[9px] bg-[#F2994A] px-4 text-base font-bold text-[#25170B] transition hover:bg-[#de8232]"
          >
            Увійти
          </button>
        </form>
      </section>
    </main>
  );
}

function AdminSetupPanel() {
  return (
    <main className="min-h-screen bg-[#F6F1EA] px-4 py-10 text-[#25201A]">
      <section className="mx-auto mt-16 w-full max-w-[34rem] rounded-[12px] border border-[#F2994A]/30 bg-white p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#F2994A]">
          Потрібне налаштування
        </p>
        <h1 className="mt-3 text-2xl font-bold">Адмін-пароль не заданий</h1>
        <p className="mt-4 text-sm leading-7 text-[#6F675E]">
          Додайте `TIMBERX_ADMIN_PASSWORD` або `ADMIN_PASSWORD` у `.env.local` та у Vercel env.
        </p>
      </section>
    </main>
  );
}

function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-[10px] border border-[#E1D7C8] bg-white">
      <div className="flex min-h-14 items-center justify-between gap-3 border-b border-[#EEE6DC] px-5 py-4">
        <h2 className="text-base font-bold uppercase tracking-[0.14em] text-[#8A8176]">{title}</h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[#8A8176]">{label}</p>
      <div className="mt-1 text-lg font-semibold leading-7 text-[#25201A]">{value}</div>
    </div>
  );
}

function FormField({
  label,
  children,
  note,
}: {
  label: string;
  children: React.ReactNode;
  note?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold uppercase tracking-[0.14em] text-[#8A8176]">
        {label}
      </span>
      <div className="mt-2">{children}</div>
      {note ? <span className="mt-1 block text-sm leading-6 text-[#8A8176]">{note}</span> : null}
    </label>
  );
}

const inputClass =
  "h-14 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-lg font-semibold text-[#25201A] outline-none placeholder:text-[#9A9288] transition focus:border-[#F2994A]/70";
const textareaClass =
  "min-h-32 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 py-3 text-lg font-semibold leading-7 text-[#25201A] outline-none placeholder:text-[#9A9288] transition focus:border-[#F2994A]/70";
const selectClass =
  "h-14 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-lg font-semibold text-[#25201A] outline-none transition focus:border-[#F2994A]/70";
const submitClass =
  "h-14 rounded-[9px] bg-[#F2994A] px-6 text-lg font-bold text-[#25170B] transition hover:bg-[#de8232]";

function ContactPanel({lead,saved}:{lead:AdminLeadDetails;saved?:string}) {
  const {publicId,contacts,recipients}=lead;
  const conflicts=primaryConflicts(contacts);
  const names:Record<string,string>={email:"Email",phone:"Телефон",telegram:"Telegram",viber:"Viber",whatsapp:"WhatsApp"};
  const emails=recipients.filter(r=>r.email && r.available && r.address);
  const matched=(value:string)=>emails.filter(r=>contactKey("email",r.address!)===contactKey("email",value));
  const types=[...new Set(["phone","email",...contacts.map(c=>c.type)])];
  return <section id="contacts" className="scroll-mt-5 space-y-4 text-sm">
    {saved==="duplicate" && <p role="alert">Цей контакт уже зареєстровано. Перевірте наявні контакти перед додаванням.</p>}
    {saved==="invalid" && <p role="alert">Перевірте формат адреси або номера з кодом країни.</p>}
    {saved==="contact" && <p role="status">Контакт додано.</p>}
    {!contacts.length && !emails.length && <p>Контактів поки немає.</p>}
    {types.map(type=>{
      const group=contacts.filter(c=>c.type===type);
      const extra=type==="email"?emails.filter(r=>!group.some(c=>matched(c.value).includes(r))):[];
      if(!group.length && !extra.length) return null;
      return <section key={type} className="space-y-2">
        <h3 className="font-bold">{names[type]??type}</h3>
        {conflicts.has(type) && <p className="rounded-lg bg-amber-50 p-2 text-amber-900">Кілька основних контактів. Оберіть один для цього каналу клієнта.</p>}
        {group.map(c=>{
          const href=getContactHref(c);
          const title=contactTitle(c.label);
          const routes=type==="email"?matched(c.value):[];
          const main=c.isPrimary && !conflicts.has(type);
          return <article key={c.id} className="space-y-2 rounded-lg border border-[#E3DBD0] bg-[#FBFAF7] p-3">
            {title && <div className="break-words font-bold">{title}</div>}
            <div className="break-all text-base font-semibold">{c.value}</div>
            {main && <strong className="text-green-800">Основний</strong>}
            {type==="email" && !routes.length && <p>Лише CRM · немає підтвердженого каналу email у Leeloo</p>}
            {routes.map(r=><div key={r.key} className="space-y-1">
              <p className="break-all text-stone-700">Leeloo · {r.label}</p>
              <ContactLetter publicId={publicId} recipient={r.key}/>
            </div>)}
            {href && <a className="block font-bold text-[#954605]" href={href}>{contactActionLabel(c)}</a>}
            {!main && <form action={editContactAction}>
              <input type="hidden" name="publicId" value={publicId}/>
              <input type="hidden" name="contactId" value={c.id}/>
              <button name="operation" value="primary" className="py-1 font-semibold text-[#954605]">Зробити основним</button>
            </form>}
            <details><summary className="cursor-pointer">Ім’я та роль</summary>
              <form action={editContactAction} className="mt-2 grid gap-2">
                <input type="hidden" name="publicId" value={publicId}/>
                <input type="hidden" name="contactId" value={c.id}/>
                <input name="label" aria-label="Ім’я та роль" defaultValue={title} placeholder="Олена · бухгалтер" maxLength={180} className="min-w-0 rounded-lg border bg-white p-2"/>
                <button name="operation" value="label" className="rounded-lg border bg-white p-2">Зберегти підпис</button>
              </form>
            </details>
          </article>;
        })}
        {extra.map(r=><article key={r.key} className="space-y-2 rounded-lg border border-orange-200 p-3">
          <strong>Leeloo · ще не додано до контактів CRM</strong>
          <p className="break-all">{r.label}</p>
          <ContactLetter publicId={publicId} recipient={r.key}/>
          <form action={addContactAction}>
            <input type="hidden" name="publicId" value={publicId}/>
            <input type="hidden" name="contactType" value="email"/>
            <input type="hidden" name="contactValue" value={r.address!}/>
            <button className="py-1 font-bold text-[#954605]">Додати до контактів CRM</button>
          </form>
        </article>)}
      </section>;
    })}
  </section>;
}

function LeadEditForm({ lead }: { lead: AdminLeadDetails }) {
  return (
    <form action={updateLeadAction} className="grid gap-4">
      <input type="hidden" name="publicId" value={lead.publicId} />
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2">
          <FormField label="Коротка назва проєкту" note="Внутрішня назва, за якою легко відрізнити цю угоду від інших заявок клієнта.">
            <input
              name="projectTitle"
              defaultValue={lead.projectTitle ?? ""}
              maxLength={220}
              placeholder="Наприклад: Ферми для складу в Києві"
              className={inputClass}
            />
          </FormField>
        </div>
        <FormField label="Статус">
          <select name="status" defaultValue={lead.status} className={selectClass}>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Пріоритет">
          <select name="priority" defaultValue={lead.priority} className={selectClass}>
            {Object.entries(priorityLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </FormField>
        <LeadProductFields
          productInterest={lead.productInterest}
          productInterestOther={lead.productInterestOther}
          projectType={lead.projectType}
        />
        <FormField label="Масштаб / кількість">
          <input name="scale" defaultValue={lead.scale ?? ""} className={inputClass} />
        </FormField>
        <FormField label="Локація" note="Місто, область або країна об’єкта. Для експорту обов’язково вкажіть країну.">
          <input name="location" defaultValue={lead.location ?? ""} className={inputClass} />
        </FormField>
        <FormField label="Строки">
          <input name="timeline" defaultValue={lead.timeline ?? ""} className={inputClass} />
        </FormField>
      </div>
      <div className="rounded-[10px] border border-[#E3DBD0] bg-[#FBFAF7] p-4">
        <h3 className="text-sm font-bold uppercase tracking-[0.18em] text-[#8A8176]">Фінанси</h3>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <FormField label="Сума КП">
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px]">
              <input
                name="proposalAmount"
                type="number"
                min="0"
                step="0.01"
                defaultValue={lead.proposalAmount ?? ""}
                placeholder="0.00"
                className={inputClass}
              />
              <select name="proposalCurrency" defaultValue={lead.proposalCurrency ?? "UAH"} className={selectClass}>
                {Object.entries(currencyOptionLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </FormField>
          <FormField label="Сума виграної угоди">
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px]">
              <input
                name="wonAmount"
                type="number"
                min="0"
                step="0.01"
                defaultValue={lead.wonAmount ?? ""}
                placeholder="0.00"
                className={inputClass}
              />
              <select name="wonCurrency" defaultValue={lead.wonCurrency ?? "UAH"} className={selectClass}>
                {Object.entries(currencyOptionLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </FormField>
          <div className="md:col-span-2">
            <FormField label="Спецумови" note="Фіксуються окремо й поки не змінюють суму КП або виграної угоди.">
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_220px]">
                <input
                  name="specialTermsValue"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={lead.specialTermsValue ?? ""}
                  placeholder="0.00"
                  className={inputClass}
                />
                <select name="specialTermsUnit" defaultValue={lead.specialTermsUnit ?? "percent"} className={selectClass}>
                  {Object.entries(specialTermsUnitLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            </FormField>
          </div>
        </div>
        <div className="mt-4 grid gap-3 text-base font-semibold text-[#6F675E] md:grid-cols-3">
          <p>КП: {formatMoney(lead.proposalAmount, lead.proposalCurrency)}</p>
          <p>Спецумови: {formatSpecialTerms(lead.specialTermsValue, lead.specialTermsUnit)}</p>
          <p>Виграна угода: {formatMoney(lead.wonAmount, lead.wonCurrency)}</p>
        </div>
      </div>
      <div className="flex justify-end">
        <button type="submit" className={submitClass}>
          Зберегти заявку
        </button>
      </div>
    </form>
  );
}

function ClientEditForm({ lead }: { lead: AdminLeadDetails }) {
  return (
    <form action={updateClientAction} className="grid gap-4">
      <input type="hidden" name="publicId" value={lead.publicId} />
      <FormField label="Ім'я">
        <input name="name" defaultValue={lead.client.name ?? ""} className={inputClass} />
      </FormField>
      <FormField label="Компанія">
        <input name="company" defaultValue={lead.client.company ?? ""} className={inputClass} />
      </FormField>
      <FormField label="Тип клієнта">
        <select name="clientType" defaultValue={lead.client.clientType ?? "unknown"} className={selectClass}>
          {Object.entries(clientTypeLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Уточнення типу клієнта" note="Обов’язково, якщо вибрано «Інше».">
        <input name="clientTypeOther" defaultValue={lead.client.clientTypeOther ?? ""} className={inputClass} />
      </FormField>
      <FormField label="Статус відносин">
        <select name="relationshipStatus" defaultValue={lead.client.relationshipStatus} className={selectClass}>
          {Object.entries(relationshipStatusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Уточнення статусу відносин" note="Обов’язково, якщо вибрано «Інше».">
        <input
          name="relationshipStatusOther"
          defaultValue={lead.client.relationshipStatusOther ?? ""}
          className={inputClass}
        />
      </FormField>
      <div className="flex justify-end">
        <button type="submit" className={submitClass}>
          Зберегти клієнта
        </button>
      </div>
    </form>
  );
}

function AddContactForm({ publicId }: { publicId: string }) {
  return (
    <form action={addContactAction} className="mt-4 grid gap-3 border-t border-[#EEE6DC] pt-4">
      <input type="hidden" name="publicId" value={publicId} />
      <div className="grid gap-3 sm:grid-cols-[130px_1fr]">
        <select name="contactType" defaultValue="phone" className={selectClass}>
          <option value="phone">Телефон</option>
          <option value="email">Email</option>
          <option value="telegram">Telegram</option>
          <option value="viber">Viber</option>
          <option value="whatsapp">WhatsApp</option>
        </select>
        <input
          name="contactValue"
          required
          placeholder="+380..., email або @username"
          className={inputClass}
        />
      </div>
      <input name="label" aria-label="Ім’я та роль" placeholder="Ім’я та роль, наприклад Олена · бухгалтер" maxLength={180} className={inputClass} />
      <label className="flex items-center gap-2 text-lg font-semibold text-[#5F5A54]">
        <input name="isPrimary" type="checkbox" className="h-5 w-5 accent-[#F2994A]" />
        Зробити основним для цього каналу замість попереднього
      </label>
      <div className="flex justify-end">
        <button type="submit" className={submitClass}>
          Додати контакт
        </button>
      </div>
    </form>
  );
}

function AddNoteForm({ publicId }: { publicId: string }) {
  return (
    <form action={addNoteAction} className="grid gap-3">
      <input type="hidden" name="publicId" value={publicId} />
      <textarea
        name="text"
        required
        placeholder="Дзвінок, домовленості, що чекаємо від клієнта, наступний крок"
        className={textareaClass}
      />
      <div className="flex justify-end">
        <button type="submit" className={submitClass}>
          Додати нотатку
        </button>
      </div>
    </form>
  );
}

function QuizPanel({ lead }: { lead: AdminLeadDetails }) {
  const quizRows = [
    [
      "Напрям",
      lead.productInterest === "Інше" && lead.productInterestOther
        ? `Інше: ${lead.productInterestOther}`
        : getProductDirectionLabel(lead.productInterest),
    ],
    ["Коротка назва проєкту", lead.projectTitle ?? lead.quiz?.projectTitle],
    ["Продукт / модель", lead.projectType],
    ["Slug проєкту", lead.quiz?.projectSlug],
    ["Категорія", lead.quiz?.projectCategory],
    ["Аудиторія", lead.quiz?.audienceType],
    ["Масштаб / кількість", lead.scale],
    ["Локація", lead.location],
    ["Строки", lead.timeline],
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {quizRows.map(([label, value]) => (
        <Field key={label} label={label ?? ""} value={valueOrEmpty(value)} />
      ))}
    </div>
  );
}

function UploadFileForm({
  publicId,
  defaultCategory = "other",
  submitLabel = "Додати файл",
}: {
  publicId: string;
  defaultCategory?: string;
  submitLabel?: string;
}) {
  return (
    <LeadFileUploadForm
      publicId={publicId}
      defaultCategory={defaultCategory}
      submitLabel={submitLabel}
    />
  );
}

function DocumentSendPanel({ lead, file, wizard = false }: {
  lead: AdminLeadDetails;
  file: AdminLeadDetails["files"][number];
  wizard?: boolean;
}) {
  const share = file.share;
  if (!share) return null;
  const proposal = file.fileCategory === "proposal";
  const choices = lead.recipients.map(({ key, label, email, available, accountId }) => ({
    key, label, email, available,
    sent: share.deliveries.some(item => item.accountId === accountId && item.status === "sent" && !item.textOnly),
    notified: share.deliveries.some(item => item.accountId === accountId && item.status === "sent" && item.textOnly),
  }));
  const title = lead.projectTitle ? ` щодо проєкту «${lead.projectTitle}»` : "";
  const documentName = proposal ? "комерційну пропозицію" : labelFromMap(fileCategoryLabels, file.fileCategory).toLowerCase();
  const form = (
    <form action={sendFileShareAction} className="mt-4 grid gap-3">
      <input type="hidden" name="publicId" value={lead.publicId} />
      <input type="hidden" name="shareId" value={share.id} />
      <DocumentRecipients
        key={share.id + share.deliveries.map(item => item.accountId + item.status + item.sentAt).join()}
        choices={choices}
        proposal={proposal}
        subject={proposal ? `Комерційна пропозиція TimberX${title}` : defaultDocumentEmailSubject(file.fileCategory, lead.projectTitle)}
        note={proposal ? "" : defaultDocumentEmailNote(file.fileCategory)}
        message={`Добрий день! Надсилаємо ${documentName} TimberX${title}.\n\nДокумент: ${share.publicUrl}\n\nПосилання дійсне до ${formatDate(share.expiresAt)} за Києвом.`}
      />
    </form>
  );
  return (
    <>
      {share.deliveries.map(item => (
        <div key={item.accountId + String(item.textOnly)} className={`mt-3 rounded-lg border p-3 text-sm break-words ${item.status === "sent"
          ? "border-sky-200 bg-sky-50 text-sky-950" : "border-amber-200 bg-amber-50 text-amber-950"}`}>
          <p className="font-bold">{item.recipient} · {item.textOnly ? "Тільки текст" : "З документом"}</p>
          <p>{item.status === "sent" ? "Передано в Leeloo"
            : item.status === "queued" ? "Готується до надсилання" : "Не вдалося підтвердити передачу в Leeloo"}</p>
          <p>{formatDate(item.sentAt ?? item.createdAt)}</p>
          <p className="mt-2 whitespace-pre-wrap">{item.messageText}</p>
        </div>
      ))}
      {share.delivery?.status === "queued" || (proposal && !wizard) ? null : !choices.length ? (
        <p>Спочатку прив’яжіть чат Leeloo в блоці «Комунікація».</p>
      ) : wizard && !share.deliveries.length ? form : (
        <details className="mt-4 rounded-lg border border-[#F2994A]/35 bg-[#FFF8EF] p-3">
          <summary className="cursor-pointer text-sm font-bold text-[#A95815]">
            {share.deliveries.length ? "Надіслати іншому одержувачу або повторити" : "Підготувати до надсилання"}
          </summary>
          {form}
        </details>
      )}
    </>
  );
}

function ProposalSendWizard({ lead }: { lead: AdminLeadDetails }) {
  const proposalFiles = lead.files
    .filter((file) => file.fileCategory === "proposal")
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
  const selectedFile =
    proposalFiles.find((file) => !file.share?.deliveries.some(item => item.status === "sent" && !item.textOnly)) ?? proposalFiles[0] ?? null;
  const shareIsActive = selectedFile?.share?.status === "active" || selectedFile?.share?.status === "opened";
  const delivery = shareIsActive ? selectedFile?.share?.delivery : null;
  const isSent = shareIsActive && selectedFile?.share?.deliveries.some(item => item.status === "sent" && !item.textOnly);
  const isQueued = delivery?.status === "queued";
  const currentStep = !selectedFile ? 1 : !shareIsActive ? 2 : !lead.leelooChat ? 3 : isSent || isQueued ? 5 : 4;
  const steps = ["Файл КП", "Захищене посилання", "Чат Leeloo", "Текст", "Результат"];

  return (
    <section id="proposal-send" className="mb-5 scroll-mt-5 rounded-[10px] border border-[#F2994A]/45 bg-[#FFF8EF] px-4 py-5 sm:px-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#A95815]">Надсилання КП</p>
          <h3 className="mt-1 text-xl font-bold text-[#25201A]">
            {isSent ? "КП передано в Leeloo" : `Крок ${currentStep} із 5`}
          </h3>
          {!isSent && <p className="mt-1 text-sm text-[#6F675E]">Виберіть канали одержувачів.</p>}
        </div>
      </div>

      <ol className="mt-5 grid gap-2 sm:grid-cols-5" aria-label="Етапи надсилання КП">
        {steps.map((step, index) => {
          const stepNumber = index + 1;
          const isComplete = isSent || stepNumber < currentStep;
          const isCurrent = !isSent && stepNumber === currentStep;

          return (
            <li
              key={step}
              className={`flex min-h-11 items-center gap-2 rounded-[8px] border px-3 py-2 text-xs font-bold ${
                isCurrent
                  ? "border-[#F2994A] bg-white text-[#8B4B13]"
                  : isComplete
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-[#E3DBD0] bg-[#FBFAF7] text-[#8A8176]"
              }`}
              aria-current={isCurrent ? "step" : undefined}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-[11px]">
                {isComplete ? "✓" : stepNumber}
              </span>
              {step}
            </li>
          );
        })}
      </ol>

      <div className="mt-5 border-t border-[#E8D8C5] pt-5">
        {!selectedFile ? (
          <div>
            <h4 className="text-base font-bold text-[#25201A]">Додайте файл комерційної пропозиції</h4>
            <p className="mt-1 text-sm leading-6 text-[#6F675E]">
              Категорію «КП» уже вибрано. Після завантаження повернемо вас до наступного кроку.
            </p>
            <UploadFileForm publicId={lead.publicId} defaultCategory="proposal" submitLabel="Завантажити КП" />
          </div>
        ) : !shareIsActive ? (
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8A8176]">Обраний файл</p>
            <p className="mt-1 text-base font-bold text-[#25201A]">{selectedFile.fileName}</p>
            <p className="mt-1 text-sm text-[#6F675E]">КП · {formatFileSize(selectedFile.fileSize)}</p>
            <form action={createFileShareAction} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
              <input type="hidden" name="publicId" value={lead.publicId} />
              <input type="hidden" name="fileId" value={selectedFile.id} />
              <label className="min-w-48 flex-1 sm:max-w-64">
                <span className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#8A8176]">Строк дії посилання</span>
                <select
                  name="expiresInDays"
                  defaultValue="7"
                  className="mt-1 h-11 w-full rounded-[8px] border border-[#D8CFC2] bg-white px-3 text-sm font-semibold text-[#25201A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
                >
                  <option value="1">1 день</option>
                  <option value="3">3 дні</option>
                  <option value="7">7 днів</option>
                  <option value="14">14 днів</option>
                  <option value="30">30 днів</option>
                </select>
              </label>
              <button type="submit" className="h-11 rounded-[8px] bg-[#F2994A] px-5 text-sm font-bold text-[#25170B] transition hover:bg-[#E88935] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]">
                Створити посилання
              </button>
            </form>
          </div>
        ) : !lead.leelooChat ? (
          <div>
            <h4 className="text-base font-bold text-[#25201A]">Прив’яжіть чат Leeloo</h4>
            <p className="mt-1 max-w-[65ch] text-sm leading-6 text-[#6F675E]">
              Файл і захищене посилання готові. Для надсилання потрібен конкретний чат цього клієнта.
            </p>
            <a
              href="#communication"
              className="mt-4 inline-flex h-11 items-center justify-center rounded-[8px] border border-[#F2994A]/55 bg-white px-4 text-sm font-bold text-[#A95815] transition hover:bg-[#FFF0DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
            >
              Перейти до комунікації
            </a>
          </div>
        ) : (
          <DocumentSendPanel lead={lead} file={selectedFile} wizard />
        )}
      </div>
    </section>
  );
}

function FilesPanel({ lead }: { lead: AdminLeadDetails }) {
  const { files, publicId } = lead;

  if (!files.length) {
    return (
      <>
        <ProposalSendWizard lead={lead} />
        <p className="text-lg text-[#6F675E]">Файлів поки немає.</p>
        <details className="mt-4 rounded-[9px] border border-[#E3DBD0] bg-[#FBFAF7] px-4 py-3">
          <summary className="cursor-pointer text-sm font-bold text-[#5F5A54] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]">
            Додати інший тип файлу
          </summary>
          <UploadFileForm publicId={publicId} />
        </details>
      </>
    );
  }

  return (
    <>
      <ProposalSendWizard lead={lead} />
      <div className="space-y-3">
        {files.map((file) => (
          <div key={file.id} className="rounded-[9px] border border-[#E3DBD0] bg-[#FBFAF7] px-4 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-lg font-bold text-[#25201A]">{file.fileName}</p>
                <p className="mt-1 text-base leading-6 text-[#6F675E]">
                  {file.source === "leeloo"
                    ? "Документ від клієнта"
                    : labelFromMap(fileCategoryLabels, file.fileCategory)} · {formatFileSize(file.fileSize)}
                </p>
              </div>
              <span className="rounded-[7px] border border-[#E3DBD0] bg-white px-2 py-1 text-sm font-semibold text-[#6F675E]">
                {formatAdminActor(file.uploadedBy)}
              </span>
            </div>
            {file.share ? (
              <div className="mt-4 rounded-[9px] border border-[#E3DBD0] bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#25201A]">
                    {file.share.status === "opened"
                      ? "Посилання відкривали"
                      : file.share.status === "active"
                        ? "Посилання активне"
                        : file.share.status === "expired"
                          ? "Термін посилання завершився"
                          : "Посилання відкликано"}
                  </p>
                  <p className="text-sm text-[#8A8176]">До {formatDate(file.share.expiresAt)}</p>
                </div>
                {file.share.status === "active" || file.share.status === "opened" ? (
                  <>
                    <p className="mt-3 break-all rounded-[7px] bg-[#F6F1EA] px-3 py-2 text-sm leading-6 text-[#5F5A54]">
                      {file.share.publicUrl}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <CopyLinkButton value={file.share.publicUrl} />
                      <a
                        href={file.share.publicUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-10 items-center justify-center rounded-[8px] border border-[#E3DBD0] bg-white px-4 text-sm font-bold text-[#5F5A54] transition hover:bg-[#F6F1EA]"
                      >
                        Перевірити
                      </a>
                      <form action={revokeFileShareAction}>
                        <input type="hidden" name="publicId" value={publicId} />
                        <input type="hidden" name="shareId" value={file.share.id} />
                        <button
                          type="submit"
                          className="h-10 rounded-[8px] border border-red-200 bg-red-50 px-4 text-sm font-bold text-red-700 transition hover:bg-red-100"
                        >
                          Відкликати
                        </button>
                      </form>
                    </div>
                    <p className="mt-3 text-xs leading-5 text-[#8A8176]">
                      Відкриттів: {file.share.openCount}
                      {file.share.lastOpenedAt ? ` · останнє ${formatDate(file.share.lastOpenedAt)}` : ""}
                    </p>
                    <DocumentSendPanel lead={lead} file={file} />
                  </>
                ) : null}
              </div>
            ) : null}

            {file.fileCategory === "internal_calculation" ? (
              <p className="mt-4 rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                Внутрішній файл не можна надсилати клієнту.
              </p>
            ) : clientShareFileCategories.has(file.fileCategory) &&
              file.fileCategory !== "proposal" &&
              (!file.share || file.share.status === "expired" || file.share.status === "revoked") ? (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-[#A95815]">Окреме посилання лише на цей файл</summary>
              <form action={createFileShareAction} className="mt-4 flex flex-wrap items-end gap-2 rounded-[9px] border border-[#F2994A]/30 bg-[#FFF8EF] p-3">
                <input type="hidden" name="publicId" value={publicId} />
                <input type="hidden" name="fileId" value={file.id} />
                <label className="min-w-40 flex-1">
                  <span className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#8A8176]">Строк дії</span>
                  <select
                    name="expiresInDays"
                    defaultValue="7"
                    className="mt-1 h-10 w-full rounded-[8px] border border-[#D8CFC2] bg-white px-3 text-sm font-semibold text-[#25201A]"
                  >
                    <option value="1">1 день</option>
                    <option value="3">3 дні</option>
                    <option value="7">7 днів</option>
                    <option value="14">14 днів</option>
                    <option value="30">30 днів</option>
                  </select>
                </label>
                <button type="submit" className="h-10 rounded-[8px] bg-[#F2994A] px-4 text-sm font-bold text-[#25170B] transition hover:bg-[#E88935]">
                  Створити посилання
                </button>
              </form>
              </details>
            ) : !clientShareFileCategories.has(file.fileCategory) ? (
              <p className="mt-4 text-sm text-[#8A8176]">Цей внутрішній файл не можна надсилати клієнту.</p>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[#8A8176]">{formatDate(file.createdAt)}</p>
              <div className="flex flex-wrap gap-2">
                {file.signedUrl ? (
                  <a
                    href={file.signedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center justify-center rounded-[8px] border border-[#F2994A]/40 bg-white px-4 text-sm font-bold text-[#A95815] transition hover:bg-[#F2994A] hover:text-[#25170B]"
                  >
                    Відкрити
                  </a>
                ) : null}
                <FileGuard publicId={publicId} id={file.id} name={file.fileName} protection={lead.fileProtection[file.id]} />
              </div>
            </div>
          </div>
        ))}
      </div>
      <UploadFileForm publicId={publicId} />
    </>
  );
}

function getEventTitle(event: AdminLeadEvent) {
  switch (event.type) {
    case "bundle_file_served": return "Передано файл за посиланням · "+String(event.metadata.name);
    case "document_bundle": return "Створено комплект документів";
    case "document_bundle_revoked": return "Доступ до комплекту відкликано";
    case "business_letter_sent":
      return "Діловий лист передано в Leeloo";
    case "manual_lead_created":
      return "Заявку створено вручну";
    case "modular_contact_confirmed":
    case "glulam_contact_confirmed": return contactTitleByCta(event.sourceCta);
    case "frame_contact_confirmed":
      switch (event.sourceCta) {
        case "frame_community": return "Завдання для громади";
        case "frame_individual": return "Індивідуальний проєкт";
        case "frame_drawings": return "Креслення й технічне завдання";
        default: return "Звернення зі сторінки каркасних будинків";
      }
    case "quiz_submitted":
      return "Клієнт заповнив квіз";
    case "messenger_opened":
      return "Клієнт відкрив Telegram";
    case "lead_updated":
      return "Оновлено заявку";
    case "lead_archived":
      return "Заявку переміщено в архів";
    case "lead_restored":
      return "Заявку повернено в роботу";
    case "client_updated":
      return "Оновлено клієнта";
    case "lead_client_reassigned":
      return "Заявку приєднано до наявного клієнта";
    case "client_merged":
      return "Картки клієнта об’єднано";
    case "contact_label_changed": return "Оновлено підпис контакту";
    case "contact_primary_changed": return "Змінено основний контакт";
    case "contact_added":
      return "Додано контакт";
    case "file_uploaded":
      return "Додано файл";
    case "manager_note":
      return "Додано нотатку";
    case "leeloo_chat_linked":
      return "Прив'язано чат Leeloo";
    case "leeloo_deal_synced":
      return "Угоду синхронізовано з Leeloo";
    case "leeloo_client_context_synced":
      return "Дані клієнта синхронізовано з Leeloo";
    case "leeloo_context_sync_failed":
      return "Помилка синхронізації даних клієнта з Leeloo";
    case "leeloo_deal_sync_failed":
      return "Помилка синхронізації угоди з Leeloo";
    case "file_share_created":
      return "Створено клієнтське посилання";
    case "file_share_revoked":
      return "Відкликано клієнтське посилання";
    case "file_sent_via_leeloo":
      return "Повідомлення передано в Leeloo";
    case "file_delivery_failed":
      return "Не вдалося надіслати повідомлення через Leeloo";
    default:
      return "Активність по заявці";
  }
}

function getManagerNotes(events: AdminLeadEvent[]) {
  return events
    .filter((event) => event.type === "manager_note" || event.type === "manual_lead_created")
    .map((event) => ({
      id: event.id,
      createdAt: event.createdAt,
      text:
        event.type === "manual_lead_created"
          ? typeof event.metadata.note === "string" ? event.metadata.note : ""
          : typeof event.metadata.text === "string" ? event.metadata.text : "",
      actor:
        typeof event.metadata.actor === "string"
          ? event.metadata.actor
          : typeof event.metadata.created_by === "string" ? event.metadata.created_by : null,
    }))
    .filter((note) => note.text);
}

function ManagerNotesPanel({ events, publicId }: { events: AdminLeadEvent[]; publicId: string }) {
  const notes = getManagerNotes(events);

  return (
    <div className="grid gap-4">
      <AddNoteForm publicId={publicId} />
      {notes.length ? (
        <div className="space-y-3 border-t border-[#EEE6DC] pt-4">
          {notes.map((note) => (
            <article key={note.id} className="rounded-[9px] border border-[#E3DBD0] bg-[#FBFAF7] px-4 py-4">
              <p className="whitespace-pre-wrap text-lg font-semibold leading-8 text-[#25201A]">{note.text}</p>
              <p className="mt-2 text-base font-semibold text-[#8A8176]">
                {formatAdminActor(note.actor)} · {formatDate(note.createdAt)}
              </p>
            </article>
          ))}
        </div>
      ) : (
        <p className="border-t border-[#EEE6DC] pt-4 text-lg text-[#6F675E]">
          Нотаток поки немає. Тут варто фіксувати домовленості, наступний крок і важливий контекст.
        </p>
      )}
    </div>
  );
}

function SourcePanel({ lead }: { lead: AdminLeadDetails }) {
  const manualEvent = lead.events.find((event) => event.type === "manual_lead_created");
  const sourceKind = typeof manualEvent?.metadata.source_kind === "string" ? manualEvent.metadata.source_kind : null;
  const sourceKindOther =
    typeof manualEvent?.metadata.source_kind_other === "string" ? manualEvent.metadata.source_kind_other : null;

  return (
    <details className="group">
      <summary className="cursor-pointer list-none text-lg font-bold text-[#A95815] transition hover:text-[#F2994A]">
        Показати джерело
      </summary>
      <div className="mt-4 grid gap-4">
        {sourceKind ? (
          <Field
            label="Джерело"
            value={sourceKind === "other" && sourceKindOther ? `Інше: ${sourceKindOther}` : labelFromMap(sourceKindLabels, sourceKind)}
          />
        ) : null}
        <Field label="Канал" value={labelFromMap(channelLabels, lead.initialChannel)} />
        <Field label="CTA" value={valueOrEmpty(lead.sourceCta)} />
        <Field label="Сторінка" value={valueOrEmpty(lead.sourcePage)} />
      </div>
    </details>
  );
}

function SentEmails({ lead }: { lead: AdminLeadDetails }) {
  const emails = lead.sentEmails;
  if (!emails.length) return null;
  function letter(event: AdminLeadEvent, latest: boolean) {
    const m = event.metadata;
    const document = event.type === "file_sent_via_leeloo";
    const lines = String(m.message_text ?? "").split("\n");
    const subject = document ? (!m.text_only && lines.length > 1 ? lines.shift() : "Повідомлення") : String(m.subject || "Лист");
    const body = document ? lines.join("\n") : String(m.body ?? "");
    const names = document ? (m.text_only ? [] : [m.file_name]) : m.files;
    const links = Array.isArray(m.links) ? m.links : [];
    const bundle = lead.bundles.find(b=>links.some(l=>l.url===b.metadata.url));
    const members = bundle ? bundleMembers(bundle.metadata) : [];
    const missing = members.filter(f=>!lead.files.some(file=>file.id===f.id && shareableCategories.includes(file.fileCategory)));
    const heading = <>
      <span className="block font-bold text-[#25201A]">{subject}</span>
      {bundle && (bundle.type==="document_bundle_revoked" ? <strong>Доступ відкликано</strong> :
        Date.parse(String(bundle.metadata.expiresAt))<=new Date().getTime() ? <strong>Строк доступу минув</strong> :
        missing.length>0 && <strong className="block text-red-800">Доступно {members.length-missing.length} із {members.length}. Бракує файлів — {missing.map(f=>f.name).join(", ")}</strong>)}
      <span className="block text-sm">Кому — {String(m.address || m.recipient || "Адресу не збережено")}</span>
      <span className="block text-xs text-stone-600">{formatDate(event.createdAt)}
        {typeof m.actor === "string" && " · " + formatAdminActor(m.actor)} · Передано в Leeloo</span>
    </>;
    const content = <div className="mt-3 space-y-3 border-t border-stone-200 pt-3">
      <p className="whitespace-pre-wrap">{body}</p>
      {Array.isArray(m.links) && m.links.map((link,i) =>
        typeof link?.url === "string" && /^https?:\/\//i.test(link.url) ?
          <a key={i} href={link.url} target="_blank" rel="noreferrer" className="block font-semibold text-[#984709] underline">
            {String(link.label || link.url)}
          </a> : null)}
      {Array.isArray(names) && names.length > 0 && <div>
        <p className="font-semibold">Файли за посиланням ({names.length})</p>
        <ul className="list-inside list-disc">{names.map((name,i)=><li key={i}>{String(name)}</li>)}</ul>
      </div>}
    </div>;
    return latest ? <article className="rounded-lg border border-stone-200 bg-white p-3">{heading}{content}</article> :
      <details key={event.id} className="mt-2 rounded-lg border border-stone-200 p-3">
        <summary className="cursor-pointer">{heading}</summary>{content}
      </details>;
  }
  return <section id="sent-emails" className="mb-5 min-w-0 space-y-2 text-sm [overflow-wrap:anywhere]">
    <h3 className="text-base font-bold">Надіслані листи ({emails.length})</h3>
    {letter(emails[0],true)}
    {emails.length>1 && <details>
      <summary className="cursor-pointer font-semibold text-[#984709]">Попередні листи ({emails.length-1})</summary>
      {emails.slice(1).map(event=>letter(event,false))}
    </details>}
  </section>;
}

function EventsPanel({ events }: { events: AdminLeadEvent[] }) {
  if (!events.length) {
    return <p className="text-lg text-[#6F675E]">Активності поки немає.</p>;
  }

  return (
    <details className="group">
      <summary className="cursor-pointer list-none text-lg font-bold text-[#A95815] transition hover:text-[#F2994A]">
        Показати активність ({events.length})
      </summary>
      <div className="mt-4 space-y-2">
        {events.map((event) => (
          <article key={event.id} className="rounded-[9px] border border-[#E3DBD0] bg-[#FBFAF7] px-4 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-lg font-bold text-[#25201A]">{getEventTitle(event)}</p>
                <p className="mt-1 text-base text-[#8A8176]">
                  {labelFromMap(channelLabels, event.channel)} · {formatDate(event.createdAt)}
                </p>
                {typeof event.metadata.actor === "string" ? (
                  <p className="mt-1 text-sm font-semibold text-[#8A8176]">
                    {formatAdminActor(event.metadata.actor)}
                  </p>
                ) : null}
              </div>
              {event.sourceCta ? (
                <span className="rounded-[7px] border border-[#E3DBD0] bg-white px-2 py-1 text-sm font-semibold text-[#6F675E]">
                  {event.sourceCta}
                </span>
              ) : null}
            </div>
            {["modular_contact_confirmed", "glulam_contact_confirmed"].includes(event.type) && <p>{contactDetails(event.metadata)}</p>}
            {["frame_contact_confirmed", "glulam_contact_confirmed", "modular_contact_confirmed"].includes(event.type) && event.metadata.routing === "repeat" &&
              <SplitContact id={event.id} />}
            {event.sourcePage ? (
              <p className="mt-2 break-words text-base leading-6 text-[#6F675E]">{event.sourcePage}</p>
            ) : null}
            {event.type === "business_letter_sent" && (
              <details className="mt-2 break-words text-sm">
                <summary className="cursor-pointer">{String(event.metadata.subject)} · {String(event.metadata.address)}</summary>
                <p className="my-2 whitespace-pre-wrap">{String(event.metadata.body)}</p>
                {Array.isArray(event.metadata.files) && <p>{event.metadata.files.join(", ")}</p>}
                {Array.isArray(event.metadata.links) && event.metadata.links.map((item, index) =>
                  <p key={index} className="break-all">{item.label} {item.url}</p>)}
              </details>
            )}
            {event.type === "leeloo_deal_sync_failed" && typeof event.metadata.error === "string" ? (
              <p className="mt-3 rounded-[8px] border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold leading-6 text-red-800">
                {event.metadata.error}
              </p>
            ) : null}
            {event.type === "leeloo_deal_synced" && typeof event.metadata.sales_plan_name === "string" ? (
              <p className="mt-3 text-sm font-semibold leading-6 text-[#6F675E]">
                {event.metadata.sales_plan_name}
                {typeof event.metadata.status_name === "string" ? ` · ${event.metadata.status_name}` : ""}
              </p>
            ) : null}
            {event.type === "lead_client_reassigned" ? (
              <p className="mt-3 text-sm font-semibold leading-6 text-[#6F675E]">
                Використано вже прив’язаний чат Leeloo. Інші заявки цього клієнта залишаються окремими угодами.
              </p>
            ) : null}
            {(event.type === "lead_archived" || event.type === "lead_restored") && typeof event.metadata.reason === "string" ? (
              <p className="mt-3 text-sm font-semibold leading-6 text-[#6F675E]">
                Причина: {archiveReasonLabel(event.metadata.reason) ?? event.metadata.reason}
                {typeof event.metadata.note === "string" && event.metadata.note ? ` · ${event.metadata.note}` : ""}
              </p>
            ) : null}
          </article>
        ))}
      </div>
    </details>
  );
}

function LeadHeader({ lead }: { lead: AdminLeadDetails }) {
  const clientName = lead.client.company ?? lead.client.name ?? "Клієнт без імені";

  return (
    <header className="border-b border-[#E1D7C8] pb-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <nav aria-label="Навігація заявки" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/admin/leads" className="text-base font-semibold text-[#6F675E] transition hover:text-[#A95815]">
              ← До списку заявок
            </Link>
            {cardIsDefault() && (
              <Link prefetch={false} href={`/admin/leads/${encodeURIComponent(lead.publicId)}/`} className="font-semibold text-[#305348]">
                Нова картка
              </Link>
            )}
            {lead.isArchived ? (
              <Link href="/admin/leads?archive=archived" className="text-base font-semibold text-[#A95815] transition hover:text-[#7C3F0F]">
                До архіву
              </Link>
            ) : null}
          </nav>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <h1 className="text-4xl font-bold tracking-normal text-[#25201A]">
              {lead.publicId}{lead.projectTitle ? ` · ${lead.projectTitle}` : ""}
            </h1>
            <StatusBadge status={lead.status} />
            <PriorityBadge priority={lead.priority} />
            {lead.isArchived ? (
              <span className="inline-flex min-h-8 items-center rounded-[8px] border border-[#D8CFC2] bg-[#F4EFE8] px-2.5 text-xs font-bold text-[#5F5A54]">
                В архіві{archiveReasonLabel(lead.archiveReason) ? `: ${archiveReasonLabel(lead.archiveReason)}` : ""}
              </span>
            ) : null}
            {lead.unreadMessageCount > 0 ? (
              <span className="inline-flex min-h-9 items-center rounded-full border border-[#F2994A]/45 bg-[#FFF0DF] px-3 text-sm font-bold text-[#8B4B13]">
                Нових повідомлень: {lead.unreadMessageCount}
              </span>
            ) : null}
          </div>
          <p className="mt-2 text-lg leading-8 text-[#6F675E]">
            {clientName} · створено {formatDate(lead.createdAt)} · оновлено {formatDate(lead.updatedAt)} · Час за Києвом
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!lead.isArchived ? (
            <a
              href="#proposal-send"
              className="inline-flex h-12 items-center justify-center rounded-[9px] bg-[#F2994A] px-5 text-base font-bold text-[#25170B] transition hover:bg-[#de8232] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
            >
              Надіслати КП
            </a>
          ) : null}
          {lead.isArchived ? (
            <form action={setLeadArchivedAction}>
              <input type="hidden" name="publicId" value={lead.publicId} />
              <input type="hidden" name="archived" value="false" />
              <button
                type="submit"
                className="h-12 rounded-[9px] border border-[#F2994A]/45 bg-[#FFF0DF] px-5 text-base font-bold text-[#A95815] transition hover:bg-[#F2994A] hover:text-[#25170B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
              >
                Повернути в роботу
              </button>
            </form>
          ) : (
            <Link
              href={`/admin/leads/${encodeURIComponent(lead.publicId)}?archive=open#archive-lead`}
              className="inline-flex h-12 items-center justify-center rounded-[9px] border border-[#D8CFC2] bg-white px-5 text-base font-bold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
            >
              В архів
            </Link>
          )}
          {lead.leelooChat && process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1" && lead.recipients.length > 1 ? (
            <a href="#leeloo-dialog" className="inline-flex h-12 items-center rounded-[9px] border border-[#F2994A] px-5 font-bold">
              Обрати діалог у Leeloo
            </a>
          ) : lead.leelooChat ? (
            <form
              action={`/admin/leads/${encodeURIComponent(lead.publicId)}/leeloo`}
              method="post"
              target="_blank"
            >
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center rounded-[9px] border border-[#F2994A]/55 bg-white px-5 text-base font-bold text-[#A95815] transition hover:bg-[#FFF0DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
              >
                Перейти в чат
              </button>
            </form>
          ) : (
            <span className="inline-flex min-h-12 items-center rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-sm font-semibold text-[#6F675E]">
              Чат ще не зв&apos;язано
            </span>
          )}
          <form action={logoutAdmin}>
            <button
              type="submit"
              className="h-12 rounded-[9px] border border-[#D8CFC2] bg-white px-5 text-lg font-semibold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815]"
            >
              Вийти
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}

function ArchiveConfirmationPanel({
  lead,
  error,
}: {
  lead: AdminLeadDetails;
  error?: string;
}) {
  const clientName = lead.client.company ?? lead.client.name ?? "Клієнт без імені";
  const errorMessage = archiveErrorMessage(error);
  const isWon = lead.status === "won";
  const statusChangingReasons = [
    ["lost", "Втрачена", "CRM: Втрачена. Leeloo: Втрачена."],
    ["spam", "Спам", "CRM: Спам. Leeloo: Втрачена."],
    ["duplicate", "Дубль", "CRM: Втрачена. Leeloo: Втрачена."],
    ["test", "Тестова заявка", "CRM: Втрачена. Leeloo: Втрачена."],
    ["non_target", "Нецільова заявка", "CRM: Втрачена. Leeloo: Втрачена."],
    ["wrong_contact", "Помилковий контакт", "CRM: Втрачена. Leeloo: Втрачена."],
  ] as const;

  return (
    <section
      id="archive-lead"
      className="mt-5 scroll-mt-5 rounded-[12px] border border-[#E6A15F] bg-[#FFF8EF] p-5 shadow-[0_12px_30px_rgba(70,43,20,0.08)]"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#A95815]">Підтвердження менеджера</p>
          <h2 className="mt-2 text-2xl font-bold text-[#25201A]">Перемістити {lead.publicId} в архів?</h2>
          <p className="mt-2 text-base leading-7 text-[#6F675E]">
            Клієнт: <strong className="text-[#25201A]">{clientName}</strong>. Поточний статус CRM: {labelFromMap(statusLabels, lead.status)}.
          </p>
        </div>
        <Link
          href={`/admin/leads/${encodeURIComponent(lead.publicId)}`}
          className="inline-flex h-10 items-center justify-center rounded-[8px] border border-[#D8CFC2] bg-white px-4 text-sm font-bold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815]"
        >
          Скасувати
        </Link>
      </div>

      {errorMessage ? (
        <p className="mt-4 rounded-[9px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold leading-6 text-red-700">
          {errorMessage}
        </p>
      ) : null}

      <form action={setLeadArchivedAction} className="mt-5 grid gap-4">
        <input type="hidden" name="publicId" value={lead.publicId} />
        <input type="hidden" name="archived" value="true" />
        <label className="block">
          <span className="text-sm font-bold text-[#25201A]">Причина архівації</span>
          <select
            name="reason"
            required
            defaultValue=""
            className="mt-2 h-12 w-full rounded-[9px] border border-[#CFC4B6] bg-white px-3 text-base font-semibold text-[#25201A] outline-none transition focus:border-[#F2994A]"
          >
            <option value="" disabled>Оберіть причину</option>
            {isWon ? <option value="completed">Завершена угода: статус Виграна не зміниться</option> : null}
            <option value="temporary">Тимчасово прибрано: статус не зміниться</option>
            {!isWon
              ? statusChangingReasons.map(([value, label, consequence]) => (
                  <option key={value} value={value}>{label}: {consequence}</option>
                ))
              : null}
          </select>
        </label>

        <label className="block">
          <span className="text-sm font-bold text-[#25201A]">Коментар менеджера, необов’язково</span>
          <textarea
            name="note"
            rows={3}
            maxLength={500}
            placeholder="Наприклад, причина втрати або чому заявку прибрано тимчасово"
            className="mt-2 w-full rounded-[9px] border border-[#CFC4B6] bg-white px-3 py-3 text-base text-[#25201A] outline-none transition placeholder:text-[#9A9288] focus:border-[#F2994A]"
          />
        </label>

        <div className="rounded-[9px] border border-[#E3DBD0] bg-white px-4 py-3 text-sm leading-6 text-[#6F675E]">
          {lead.leelooChat
            ? "Якщо обрана причина змінює статус, CRM оновить угоду в Leeloo лише після цього підтвердження."
            : "Чат Leeloo не прив’язаний. Заявка буде заархівована в CRM, а зміна в Leeloo не виконуватиметься."}
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            className="inline-flex h-12 items-center justify-center rounded-[9px] bg-[#A95815] px-5 text-base font-bold text-white transition hover:bg-[#8E4610] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
          >
            Підтвердити архівацію
          </button>
          <Link
            href={`/admin/leads/${encodeURIComponent(lead.publicId)}`}
            className="inline-flex h-12 items-center justify-center rounded-[9px] border border-[#D8CFC2] bg-white px-5 text-base font-bold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815]"
          >
            Залишити в роботі
          </Link>
        </div>
      </form>
    </section>
  );
}

function LeelooChatPanel({ lead }: { lead: AdminLeadDetails }) {
  if (lead.leelooChat) {
    const recentMessages = lead.chatMessages.slice(0, 100).reverse();

    return (
      <div>
        <p className="text-lg font-bold text-[#25201A]">
          {lead.leelooChat.displayName ?? "Чат клієнта"}
        </p>
        <p className="mt-1 text-sm leading-6 text-[#6F675E]">
          Чат зв&apos;язаний із цим клієнтом. Відповіді менеджера ведуться в Leeloo.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-semibold">
          {lead.unreadMessageCount > 0 ? (
            <span className="inline-flex min-h-8 items-center rounded-full border border-[#F2994A]/45 bg-[#FFF0DF] px-3 text-[#8B4B13]">
              Непрочитані: {lead.unreadMessageCount}
            </span>
          ) : (
            <span className="inline-flex min-h-8 items-center rounded-full border border-[#D8CFC2] bg-[#FBFAF7] px-3 text-[#6F675E]">
              Нових повідомлень немає
            </span>
          )}
          {lead.lastMessageAt ? (
            <span className="text-[#8A8176]">Останнє: {formatDate(lead.lastMessageAt)}</span>
          ) : null}
        </div>
        <form
          action={`/admin/leads/${encodeURIComponent(lead.publicId)}/leeloo`}
          method="post"
          target="_blank"
          className="mt-4"
        >
          {process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1" && lead.recipients.length > 1 && (
            <label className="mb-2 block text-sm font-semibold">Діалог у Leeloo
              <select id="leeloo-dialog" name="recipient" required defaultValue="" className="mt-1 w-full rounded-lg border p-2">
                <option value="">Оберіть канал та одержувача</option>
                {lead.recipients.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
            </label>
          )}
          <button
            type="submit"
            className="inline-flex h-11 w-full items-center justify-center rounded-[9px] bg-[#F2994A] px-4 text-sm font-bold text-[#25170B] transition hover:bg-[#de8232] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
          >
            Відкрити діалог у Leeloo
          </button>
        </form>
        <form action={syncLeelooChatAction} className="mt-2">
          <input type="hidden" name="publicId" value={lead.publicId} />
          <button
            type="submit"
            className="inline-flex h-10 w-full items-center justify-center rounded-[9px] border border-[#D8CFC2] bg-white px-4 text-sm font-bold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815]"
          >
            Оновити листування
          </button>
        </form>
        <form action={syncLeelooDealAction} className="mt-2">
          <input type="hidden" name="publicId" value={lead.publicId} />
          <button
            type="submit"
            className="inline-flex h-10 w-full items-center justify-center rounded-[9px] border border-[#D8CFC2] bg-white px-4 text-sm font-bold text-[#5F5A54] transition hover:border-[#F2994A]/60 hover:text-[#A95815]"
          >
            Синхронізувати план з Leeloo
          </button>
        </form>
        <details className="mt-4 border-t border-[#EEE6DC] pt-4">
          <summary className="cursor-pointer text-sm font-bold text-[#5F5A54]">
            Історія листування ({lead.chatMessages.length})
          </summary>
          {recentMessages.length ? (
            <div className="mt-3 max-h-[34rem] space-y-2 overflow-y-auto pr-1">
              {recentMessages.map((message) => (
                <article
                  key={message.id}
                  className={`rounded-[9px] border px-3 py-2 ${
                    message.direction === "outgoing"
                      ? "ml-5 border-[#F2994A]/30 bg-[#FFF6EC]"
                      : message.isUnread
                        ? "mr-5 border-[#F2994A]/45 bg-[#FFF0DF]"
                        : "mr-5 border-[#E3DBD0] bg-[#FBFAF7]"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#25201A]">
                    {message.text ?? `Повідомлення типу ${message.messageType}`}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-[#8A8176]">
                    {message.direction === "outgoing" ? "Менеджер / автоматизація" : "Клієнт"}
                    {message.channelType && " · " + (channelLabels[message.channelType] ?? message.channelType)}
                    {message.isUnread ? " · Нове" : ""}
                    {" · "}
                    {formatDate(message.createdAt)}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm leading-6 text-[#8A8176]">
              Повідомлення ще не синхронізовано. Натисніть «Оновити листування».
            </p>
          )}
          {lead.leelooChat.lastSyncedAt ? (
            <p className="mt-3 text-xs text-[#8A8176]">
              Остання синхронізація: {formatDate(lead.leelooChat.lastSyncedAt)}
            </p>
          ) : null}
        </details>
      </div>
    );
  }

  return (
    <div>
      <p className="text-lg font-bold text-[#25201A]">Чат ще не зв&apos;язано</p>
      <p className="mt-1 text-sm leading-6 text-[#6F675E]">
        Заявка залишається повноцінною в CRM. Якщо клієнт підключиться до каналу, вставте адресу його
        діалогу нижче, щоб додати листування.
      </p>
      <form action={linkLeelooChatAction} className="mt-4 grid gap-3">
        <input type="hidden" name="publicId" value={lead.publicId} />
        <label className="block">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8A8176]">
            Посилання на чат Leeloo
          </span>
          <input
            name="chatUrl"
            type="url"
            required
            placeholder="https://app.leeloo.ai/chats/all/..."
            className="mt-2 h-12 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-3 text-sm font-semibold text-[#25201A] outline-none transition placeholder:text-[#9A9288] focus:border-[#F2994A]/70"
          />
        </label>
        <button
          type="submit"
          className="h-11 rounded-[9px] border border-[#F2994A]/55 bg-white px-4 text-sm font-bold text-[#A95815] transition hover:bg-[#FFF0DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
        >
          Прив&apos;язати чат
        </button>
      </form>
    </div>
  );
}

function LeadDetail({ lead, bundleIds, saved, archiveError, archiveOpen, uploadError, integrationError, shareError, sendError }: { lead: AdminLeadDetails } & LeadDetailMessages) {
  const message = savedMessage(saved);
  const errorMessage = uploadErrorMessage(uploadError);
  const leelooErrorMessage = integrationErrorMessage(integrationError);
  const fileShareError = shareErrorMessage(shareError);
  const fileSendError = sendErrorMessage(sendError);

  return (
    <main className="min-h-screen bg-[#F6F1EA] px-4 py-6 text-[#25201A] md:px-6 lg:px-8">
      <div className="mx-auto max-w-[96rem]">
        <LeadHeader lead={lead} />

        {archiveOpen && !lead.isArchived ? (
          <ArchiveConfirmationPanel lead={lead} error={archiveError} />
        ) : null}

        <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(380px,0.38fr)]">
          <div className="space-y-4">
            {message ? (
              <section className={`rounded-[10px] px-4 py-3 text-base font-semibold ${saved === "archived_sync_failed" ? "border border-amber-300 bg-amber-50 text-amber-800" : saved === "file_sent" ? "border border-sky-200 bg-sky-50 text-sky-900" : "border border-emerald-200 bg-emerald-50 text-emerald-700"}`}>
                {message}
              </section>
            ) : null}
            {errorMessage ? (
              <section className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-base font-semibold text-red-700">
                {errorMessage}
              </section>
            ) : null}
            {leelooErrorMessage ? (
              <section className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-base font-semibold text-red-700">
                {leelooErrorMessage}
              </section>
            ) : null}
            {fileShareError ? (
              <section className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-base font-semibold text-red-700">
                {fileShareError}
              </section>
            ) : null}
            {fileSendError ? (
              <section className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-base font-semibold text-red-700">
                {fileSendError}
              </section>
            ) : null}

            <Panel title="Заявка">
              <LeadEditForm lead={lead} />
            </Panel>

            <Panel title="Дані з квізу">
              <QuizPanel lead={lead} />
            </Panel>

            <Panel title="Нотатки менеджера">
              <ManagerNotesPanel events={lead.events} publicId={lead.publicId} />
            </Panel>

            <Panel title="Файли">
              <FileBundle key={lead.publicId+":"+bundleIds} publicId={lead.publicId} initial={bundleIds || ""}
                files={lead.files.filter(f=>shareableCategories.includes(f.fileCategory)).map(f=>({
                  id:f.id,name:f.fileName,size:f.fileSize??0,added:formatDate(f.createdAt)
                }))} />
              <FilesPanel lead={lead} />
            </Panel>
          </div>

          <aside className="space-y-4">
            <section id="communication" className="scroll-mt-5">
              <Panel title="Комунікація">
                <BusinessLetter publicId={lead.publicId}
                  recipients={lead.recipients.filter(r => r.email && r.available).map(({key,label}) => ({key,label}))}
                  files={lead.files.filter(f=>shareableCategories.includes(f.fileCategory)).map(f=>({
                    id:f.id,name:f.fileName,size:f.fileSize??0,category:labelFromMap(fileCategoryLabels,f.fileCategory)
                  }))}
                />
                <SentEmails lead={lead} />
                {!!lead.bundles.length && <details id="bundle-history" className="mb-4 text-sm">
                  <summary className="cursor-pointer font-semibold">Комплекти документів ({lead.bundles.length})</summary>
                  {lead.bundles.map(bundle=>{
                    const {url,subject,expiresAt} = bundle.metadata;
                    const files = bundleMembers(bundle.metadata);
                    const missing = files.filter(f=>!lead.files.some(file=>file.id===f.id && shareableCategories.includes(file.fileCategory)));
                    const revoked = bundle.type==="document_bundle_revoked";
                    const active = !revoked && Date.parse(String(expiresAt)) > new Date().getTime();
                    return <article key={bundle.id} className="mt-2 space-y-2 break-words rounded-lg border p-3">
                      <strong>{String(subject)}</strong>
                      <p>{formatDate(bundle.createdAt)} · {revoked?"Відкликано":active?"Доступ до "+formatDate(String(expiresAt)):"Строк минув"}</p>
                      {active && missing.length>0 && <p className="font-bold text-red-800">Доступно {files.length-missing.length} із {files.length}. Створіть новий комплект із повним складом.</p>}
                      <ul className="space-y-2">{files.map(f=>{
                        const transfer = lead.bundleTransfers.find(t=>t.metadata.bundleId===bundle.id && t.metadata.fileId===f.id);
                        return <li key={f.id}>{f.name}
                          {missing.includes(f) && <strong className="block text-red-800">Файл недоступний</strong>}
                          <span className={transfer?"block text-green-800":"block text-stone-600"}>
                            {transfer?"✓ Передано за посиланням · "+formatDate(transfer.createdAt):"Завантаження не зафіксовано"}
                          </span>
                        </li>;
                      })}</ul>
                      <p className="text-xs">Показано першу повну передачу файлу за спільним посиланням. Хто завантажив файл, визначити неможливо.</p>
                      {active && <form action={revokeBundleAction} className="flex flex-wrap items-center gap-3">
                        <input type="hidden" name="publicId" value={lead.publicId}/>
                        <input type="hidden" name="bundleId" value={bundle.id}/>
                        <CopyLinkButton value={String(url)}/>
                        <a href={String(url)} target="_blank" rel="noreferrer">Переглянути</a>
                        <button className="font-bold text-red-700">Відкликати для всіх</button>
                      </form>}
                    </article>;
                  })}
                </details>}
                <LeelooChatPanel lead={lead} />
              </Panel>
            </section>

            <Panel title="Клієнт">
              <ClientEditForm lead={lead} />
            </Panel>

            <Panel title="Контакти">
              <ContactPanel lead={lead} saved={saved} />
              <AddContactForm publicId={lead.publicId} />
            </Panel>

            <Panel title="Джерело">
              <SourcePanel lead={lead} />
            </Panel>

            <Panel title="Активність">
              <EventsPanel events={lead.events} />
            </Panel>
          </aside>
        </div>
      </div>
    </main>
  );
}

export default async function AdminLeadDetailsPage({ params, searchParams }: PageProps) {
  const [{ publicId }, rawSearchParams] = await Promise.all([params, searchParams]);
  const authReason = firstValue(rawSearchParams?.auth);
  const saved = firstValue(rawSearchParams?.saved);
  const archiveError = firstValue(rawSearchParams?.archiveError);
  const archiveOpen = firstValue(rawSearchParams?.archive) === "open";
  const uploadError = firstValue(rawSearchParams?.uploadError);
  const integrationError = firstValue(rawSearchParams?.integrationError);
  const shareError = firstValue(rawSearchParams?.shareError);
  const sendError = firstValue(rawSearchParams?.sendError);

  if (!isAdminConfigured()) {
    return <AdminSetupPanel />;
  }

  const view = firstValue(rawSearchParams?.view);
  const primary = cardIsDefault();
  const created = saved === "manual_created" || saved === "manual_reused";
  // Keep the original forms and their success and error messages together.
  const legacyAction = (saved && !created) || archiveOpen || archiveError ||
    uploadError || integrationError || shareError || sendError ||
    firstValue(rawSearchParams?.bundle) || firstValue(rawSearchParams?.refresh);
  const pilot = view === "pilot" || (primary && !view && !legacyAction);
  const preview = view === "preview";
  if (preview && !localCardDemoEnabled()) notFound();
  if (pilot && process.env.TIMBERX_CRM_CARD_PILOT !== "1") notFound();

  const detail = "/admin/leads/" + encodeURIComponent(publicId) + "/";
  const classic = detail + "?view=classic";
  if (!(await isAdminAuthenticated())) {
    const returnTo = view === "classic" ? classic
      : view === "pilot" || preview ? detail + "?view=" + view
      : primary ? detail : undefined;
    return <LoginPanel reason={authReason} returnTo={returnTo} />;
  }

  // Never fall through to classic synchronization, even when preview data is unavailable.
  if (pilot || preview) {
    if (pilot && !(await canViewCardPilot())) notFound();
    let card;
    try {
      card = await getLeadPreview(publicId);
    } catch (error) {
      if (!pilot) throw error;
      return (
        <main className="mx-auto max-w-xl p-8">
          <h1 className="text-xl font-semibold">Не вдалося завантажити нову картку</h1>
          <p className="my-4">Дані заявки не змінено. Можна відкрити попередню картку.</p>
          <a className="underline" href={classic}>Відкрити попередню картку</a>
        </main>
      );
    }
    if (!card) notFound();
    return (
      <LeadPreviewCard
        key={publicId}
        data={card}
        pilot={pilot}
        primary={primary}
        notice={created ? savedMessage(saved) ?? undefined : undefined}
        initialChat={firstValue(rawSearchParams?.section) === "chat"}
        initialAccount={firstValue(rawSearchParams?.reply) || ""}
        labels={{
          status: statusLabels, priority: priorityLabels, files: fileCategoryLabels,
          clients: clientTypeLabels, relationships: relationshipStatusLabels,
        }}
      />
    );
  }

  let syncWarning: string | undefined;
  let refreshed = false;
  try {
    const result = await syncAdminLeadChatHistory(publicId);
    if ("warning" in result) {
      syncWarning = result.warning;
      refreshed = (result.completed ?? 0) > 0 && !syncWarning;
    }
  } catch (error) {
    if (process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1") syncWarning = "chat_unavailable";
    else console.error("Automatic Leeloo chat history sync failed", error);
  }

  const lead = await getAdminLeadDetails(publicId);

  if (!lead) {
    notFound();
  }

  return (
    <LeadDetail
      lead={lead}
      bundleIds={firstValue(rawSearchParams?.bundle)}
      saved={refreshed && firstValue(rawSearchParams?.refresh) === "chat" ? "leeloo_synced" : saved}
      archiveError={archiveError}
      archiveOpen={archiveOpen}
      uploadError={uploadError}
      integrationError={integrationError || syncWarning}
      shareError={shareError}
      sendError={sendError}
    />
  );
}
