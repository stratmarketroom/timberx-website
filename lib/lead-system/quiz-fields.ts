const limits = {
  projectSlug: 220, projectTitle: 220, projectCategory: 220,
  sourcePage: 500, sourceCta: 160, scale: 220, timeline: 220, location: 220,
  name: 160, phone: 40, landingPage: 1000, referrer: 1000, gclid: 300, fbclid: 300,
  utmSource: 200, utmMedium: 200, utmCampaign: 200, utmTerm: 200, utmContent: 200,
};

export function quizFields(input: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(limits).map(([field, max]) => [
    field, typeof input[field] === "string" ? input[field].trim().slice(0, max) || null : null,
  ])) as Record<keyof typeof limits, string | null>;
}
