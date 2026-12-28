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

export const generalDirection = "Інше";
export const trussDirection = "Покрівельні ферми з МЗП";
export const modularDirection = "Модульні будинки";
export const glulamDirection = "Клеєний брус і конструкції";
export const frameDirection = "Каркасні будинки";
const base = "https://go.timberx.com.ua/";
export const tunnelForms = {
  [trussDirection]: { quiz: "893ihl", email: "jhtnti" },
  [frameDirection]: { quiz: "ag6c2b", email: "1ei303" },
  [glulamDirection]: { quiz: "otxyt4", email: "e44j09" },
  [modularDirection]: { quiz: "vy1vvo", email: "k5ieap" },
  "Мономодулі": { quiz: "yle2qk", email: "hbwgid" },
  "Інше": { quiz: "jto6ee", email: "f5zldy" },
} as const;

export const trussEntryUrl = base + tunnelForms[trussDirection].quiz;
export const trussEmailEntryUrl = base + tunnelForms[trussDirection].email;
export const leelooSiteEntryUrl = base + tunnelForms.Інше.quiz;
export const frameHomesLeelooSiteEntryUrl = base + tunnelForms[frameDirection].quiz;
export const emailProjectLeelooEntryUrl = base + tunnelForms.Інше.email;
export const builderDirectCtas = ["builders_hero", "builders_economics", "builders_estimate"] as const;
export const factoryDirectCtas = ["factory_hero", "factory_materials", "factory_economics", "factory_estimate"] as const;
export const crewDirectCtas = ["crew_hero", "crew_kit", "crew_economics", "crew_estimate"] as const;
export const communityDirectCtas = ["community_hero", "community_kit", "community_economics", "community_estimate"] as const;
export const generalDirectCtas = [
  ...crewDirectCtas,
  ...communityDirectCtas,
  ...builderDirectCtas,
  ...factoryDirectCtas,
  "general_header", "general_mobile", "contacts_channels", "production_hero", "production_project",
] as const;
export const generalEmailCtas = ["home_email", "footer_email", "contacts_email", "contacts_email_button"] as const;
export function isGeneralHeaderPage(path: unknown) {
  return typeof path === "string" && ["", "/contacts", "/cases", "/technologies", "/proekty", "/rishennia/dlya-budivelnykh-kompaniy", "/rishennia/dlya-zavodiv-ta-vyrobnytstv", "/rishennia/dlya-bryhad", "/modulni-budynky/dlya-gromad"]
    .includes(path.replace(/\/$/, ""));
}
export const trussDirectCtas = ["truss_header", "truss_mobile"] as const;
export function isTrussPage(path: unknown) {
  return typeof path === "string" && path.replace(/\/$/, "") === "/derevyani-fermy-mzp";
}
export const modularEntryUrl = base + tunnelForms[modularDirection].quiz;
export const modularDirectCtas = ["modular_header", "modular_mobile"] as const;
export function isModularPage(path: unknown) {
  return typeof path === "string" && /^\/modulni-budynky(?:\/(?:dlya-developeriv|dlya-zhk|faq|proekty(?:\/[a-z0-9-]+)?))?\/?$/.test(path);
}
export const glulamEntryUrl = base + tunnelForms[glulamDirection].quiz;
export const glulamDirectCtas = ["glulam_hero","glulam_production","glulam_header","glulam_mobile"] as const;
export function isGlulamPage(path: unknown) {
  return typeof path === "string" && /^\/kleyeni-konstruktsii(?:\/dlya-genpidriadnykiv)?\/?$/.test(path);
}
export const frameDirectCtas = [
  "frame_community", "frame_individual", "frame_drawings", "frame_header", "frame_mobile",
] as const;

export function isFramePage(path: unknown) {
  return typeof path === "string" && [
    "/karkasno-panelni-budynky",
    "/proekty/karkasno-panelnyi-budynok-77m",
    "/proekty/panelno-modulnyi-budynok-93m",
  ].includes(path.replace(/\/$/, ""));
}

export function resolveLeelooSiteEntryUrl(pathname: string) {
  return pathname.replace(/\/$/, "") === "/karkasno-panelni-budynky"
    ? frameHomesLeelooSiteEntryUrl
    : leelooSiteEntryUrl;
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
  trussTicket,
  generalTicket,
  modularTicket,
  glulamTicket,
  frameTicket,
  productInterest,
  entryUrl,
}: {
  sourceCta: string;
  leadPublicId?: string | null;
  trussTicket?: string;
  generalTicket?: string;
  modularTicket?: string;
  glulamTicket?: string;
  frameTicket?: string;
  productInterest?: string | null;
  entryUrl?: string;
}) {
  const resolvedEntryUrl = entryUrl ?? (
    typeof window === "undefined"
      ? leelooSiteEntryUrl
      : resolveLeelooSiteEntryUrl(window.location.pathname)
  );

  if (typeof window === "undefined") {
    return resolvedEntryUrl;
  }

  const attribution = getLeadAttribution();
  const url = new URL(resolvedEntryUrl);

  // The original ad content is already in quiz_attempts. Only change the outbound URL.
  const directEmail = generalEmailCtas.some(cta => cta === sourceCta);
  if (generalTicket !== undefined && (trussTicket !== undefined || frameTicket !== undefined ||
      modularTicket !== undefined || glulamTicket !== undefined || leadPublicId ||
      resolvedEntryUrl !== (directEmail ? emailProjectLeelooEntryUrl : leelooSiteEntryUrl) ||
      productInterest !== generalDirection || !/^Q-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(generalTicket))) {
    throw new Error("Некоректний код переходу до загальної форми.");
  }
  if (trussTicket !== undefined && (resolvedEntryUrl !== trussEntryUrl || leadPublicId ||
      !/^Q-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(trussTicket))) {
    throw new Error("Некоректний код переходу до форми ферм.");
  }
  if (modularTicket !== undefined && (trussTicket !== undefined || frameTicket !== undefined || glulamTicket !== undefined ||
      leadPublicId || resolvedEntryUrl !== modularEntryUrl || productInterest !== modularDirection ||
      !/^Q-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(modularTicket))) {
    throw new Error("Некоректний код переходу до форми модульних будинків.");
  }
  if (glulamTicket !== undefined && (trussTicket !== undefined || frameTicket !== undefined || leadPublicId ||
      resolvedEntryUrl !== glulamEntryUrl || productInterest !== glulamDirection ||
      !/^Q-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(glulamTicket))) {
    throw new Error("Некоректний код переходу до форми клеєних конструкцій.");
  }
  if (frameTicket !== undefined && (trussTicket !== undefined || leadPublicId ||
      resolvedEntryUrl !== frameHomesLeelooSiteEntryUrl || productInterest !== frameDirection ||
      !/^Q-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(frameTicket))) {
    throw new Error("Некоректний код переходу до форми каркасних будинків.");
  }
  const params = {
    utm_source: attribution?.utmSource ?? "timberx_site",
    utm_medium: attribution?.utmMedium ?? "website_messenger",
    utm_campaign: attribution?.utmCampaign,
    utm_term: attribution?.utmTerm,
    utm_content: generalTicket ? (directEmail ? "txmail_" : "txsite_") + generalTicket.slice(2) : modularTicket ? `txmod_${modularTicket.slice(2)}` : glulamTicket ? `txglulam_${glulamTicket.slice(2)}` : frameTicket ? `txframe_${frameTicket.slice(2)}` : trussTicket ? `roof_${trussTicket.slice(2)}` : attribution?.utmContent ?? sourceCta,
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
