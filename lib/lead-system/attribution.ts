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

export const leelooSiteEntryUrl = "https://wep.wf/jto6ee?traffic_mark=65ni5e";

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
  productInterest,
}: {
  sourceCta: string;
  leadPublicId?: string | null;
  productInterest?: string | null;
}) {
  if (typeof window === "undefined") {
    return leelooSiteEntryUrl;
  }

  const attribution = getLeadAttribution();
  const url = new URL(leelooSiteEntryUrl);

  const params = {
    utm_source: attribution?.utmSource ?? "timberx_site",
    utm_medium: attribution?.utmMedium ?? "website_messenger",
    utm_campaign: attribution?.utmCampaign,
    utm_term: attribution?.utmTerm,
    utm_content: attribution?.utmContent ?? sourceCta,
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
  // so values such as "Мономодулі та модульні рішення" reach filters unchanged.
  return url.toString().replace(/\+/g, "%20");
}
