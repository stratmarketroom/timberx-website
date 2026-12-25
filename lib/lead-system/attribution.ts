import type { ProductDirection } from "@/lib/product-catalog";

export type LeadAttribution = {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
  gclid: string | null;
  fbclid: string | null;
  referrer: string | null;
  landingPage: string | null;
};

const storageKey = "timberx_lead_attribution_v1";

export const trussDirection = "Покрівельні ферми з МЗП";
const base = "https://go.timberx.com.ua/";
// Leeloo issues a separate “Сайт TimberX” traffic mark for each form.
const siteMarks = {
  "893ihl": "qci28l", jhtnti: "m8kjnq",
  ag6c2b: "6jpjg1", "1ei303": "nvt1je",
  otxyt4: "ginke5", e44j09: "1qqyhe",
  vy1vvo: "aghiu2", k5ieap: "hlzp17",
  yle2qk: "8zoked", hbwgid: "yz58xh",
  jto6ee: "65ni5e", f5zldy: "xmnb1w",
} as const;
function siteLink(code: keyof typeof siteMarks) {
  return base + code + "?traffic_mark=" + siteMarks[code];
}
function form(combined: keyof typeof siteMarks, email: keyof typeof siteMarks, id: string, emailId: string) {
  return { url: siteLink(combined), email: siteLink(email), id, emailId };
}

export const forms = {
  [trussDirection]: form("893ihl", "jhtnti", "6b2cc97d591777fb7b5e9785", "6b2cc9fe591777fb7b5eb3a9"),
  "Каркасні будинки": form("ag6c2b", "1ei303", "6b200ea38542103b4aa2f647", "6b2020f075b7005998c8b5e3"),
  "Клеєний брус і конструкції": form("otxyt4", "e44j09", "6b2ce0dab4497a00b80973fc", "6b2ce0dab4497a00b80973fb"),
  "Модульні будинки": form("vy1vvo", "k5ieap", "6b2ce1305e2b4d7ecc7701d2", "6b2ce1305e2b4d7ecc7701d1"),
  "Мономодулі": form("yle2qk", "hbwgid", "6b2ce16ab4497a00b80995f8", "6b2ce16ab4497a00b80995f9"),
  "Інше": form("jto6ee", "f5zldy", "6b154a15adaddbe301a688d3", "6b216c3769841f0feb6bc394"),
} satisfies Record<ProductDirection, ReturnType<typeof form>>;

export function isDirection(value: unknown): value is ProductDirection {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(forms, value);
}

export const trussEntryUrl = forms[trussDirection].url;
export const leelooSiteEntryUrl = forms.Інше.url;
export const frameHomesLeelooSiteEntryUrl = forms["Каркасні будинки"].url;
export const emailProjectLeelooEntryUrl = forms.Інше.email;

export function pageDirection(pathname: string): ProductDirection {
  const [, section, slug] = pathname.split("/");
  switch (section) {
    case "derevyani-fermy-mzp": return trussDirection;
    case "karkasno-panelni-budynky": return "Каркасні будинки";
    case "kleyeni-konstruktsii": return "Клеєний брус і конструкції";
    case "modulni-budynky": return "Модульні будинки";
    case "monomodul": return "Мономодулі";
    case "proekty":
      if (["karkasno-panelnyi-budynok-77m", "panelno-modulnyi-budynok-93m"].includes(slug)) return "Каркасні будинки";
  }
  return "Інше";
}

export function resolveLeelooSiteEntryUrl(pathname: string) {
  return forms[pageDirection(pathname)].url;
}

function cleanValue(value: string | null, maxLength = 1000) {
  const cleaned = value?.trim();
  return cleaned ? cleaned.slice(0, maxLength) : null;
}

function readCurrentAttribution(): LeadAttribution {
  const params = new URLSearchParams(window.location.search);

  return {
    utmSource: cleanValue(params.get("utm_source"), 200),
    utmMedium: cleanValue(params.get("utm_medium"), 200),
    utmCampaign: cleanValue(params.get("utm_campaign"), 200),
    utmTerm: cleanValue(params.get("utm_term"), 200),
    utmContent: cleanValue(params.get("utm_content"), 200),
    gclid: cleanValue(params.get("gclid"), 300),
    fbclid: cleanValue(params.get("fbclid"), 300),
    referrer: cleanValue(document.referrer),
    landingPage: cleanValue(window.location.href),
  };
}

function readStoredAttribution() {
  try {
    const stored = window.sessionStorage.getItem(storageKey);
    return stored ? (JSON.parse(stored) as LeadAttribution) : null;
  } catch {
    return null;
  }
}

export function captureLeadAttribution() {
  if (typeof window === "undefined") {
    return null;
  }

  const stored = readStoredAttribution();

  if (stored) {
    return stored;
  }

  const current = readCurrentAttribution();

  // Keep the first meaningful visit in the browser session. A direct internal
  // page view must not overwrite the original ad or referral source.
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(current));
  } catch {
    // Attribution must never block the lead form.
  }

  return current;
}

export function getLeadAttribution() {
  if (typeof window === "undefined") {
    return null;
  }

  return readStoredAttribution() ?? captureLeadAttribution();
}

export function buildLeelooEntryUrl({
  sourceCta,
  leadPublicId,
  quizTicket,
  productInterest,
  entryUrl,
  attribution: provided,
}: {
  attribution?: Partial<LeadAttribution>;
  sourceCta: string;
  leadPublicId?: string | null;
  quizTicket?: string;
  productInterest?: string | null;
  entryUrl?: string;
}) {
  const resolvedEntryUrl = entryUrl ?? (
    typeof window === "undefined"
      ? leelooSiteEntryUrl
      : resolveLeelooSiteEntryUrl(window.location.pathname)
  );

  if (!provided && typeof window === "undefined") {
    return resolvedEntryUrl;
  }

  const attribution = provided ?? getLeadAttribution();
  const url = new URL(resolvedEntryUrl);

  // The original ad content is already in quiz_attempts. Only change the outbound URL.
  if (quizTicket !== undefined && (!isDirection(productInterest) || resolvedEntryUrl !== forms[productInterest].url || leadPublicId ||
      !/^Q-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(quizTicket))) {
    throw new Error("Некоректний код переходу до форми.");
  }
  // Keep the existing “Запит КП” source only when the final direction still matches.
  if (sourceCta === "frame_price" && productInterest === "Каркасні будинки" &&
      resolvedEntryUrl === frameHomesLeelooSiteEntryUrl) {
    url.searchParams.set("traffic_mark", "n56kw8");
  }
  const params = {
    utm_source: attribution?.utmSource ?? "timberx_site",
    utm_medium: attribution?.utmMedium ?? "website_messenger",
    utm_campaign: attribution?.utmCampaign,
    utm_term: attribution?.utmTerm,
    utm_content: quizTicket ? `${productInterest === trussDirection ? "roof" : "quiz"}_${quizTicket.slice(2)}` : attribution?.utmContent ?? sourceCta,
    gclid: attribution?.gclid,
    fbclid: attribution?.fbclid,
    crm_lead_id: leadPublicId,
    product_interest: productInterest,
  };

  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      url.searchParams.set(key, value);
    }
  });

  // URLSearchParams serializes spaces as `+`, but Leeloo stores `+` literally
  // in custom fields received through an LGT link. Use RFC 3986-style `%20`
  // so values such as "Модульні будинки" reach filters unchanged.
  return url.toString().replace(/\+/g, "%20");
}
