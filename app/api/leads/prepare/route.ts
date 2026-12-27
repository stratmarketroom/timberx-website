import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { intakeRpc } from "@/lib/lead-system/supabase-rest";
import { framePilotEnabled, trussDirection } from "@/lib/lead-system/attribution";

const limits = {
  sourcePage: 500, sourceCta: 160, scale: 220, timeline: 220, location: 220,
  name: 160, phone: 40, landingPage: 1000, referrer: 1000, gclid: 300, fbclid: 300,
  utmSource: 200, utmMedium: 200, utmCampaign: 200, utmTerm: 200, utmContent: 200,
};

export async function POST(request: Request) {
  const trussEnabled = process.env.NEXT_PUBLIC_TRUSS_PILOT === "1";
  if ((!trussEnabled && process.env.NEXT_PUBLIC_FRAME_PILOT !== "1") || process.env.TIMBERX_CRM_SEQUENCE !== "1" ||
      process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC !== "1" || process.env.TIMBERX_QUIZ_CONFIRM !== "1") {
    return Response.json({ ok: false }, { status: 503 });
  }
  const rate = checkRateLimit({ key: "quiz:" + getClientIp(request), limit: 5, windowMs: 600000 });
  if (!rate.allowed) return rateLimitResponse(rate);
  const input = await request.json().catch(() => null);
  const allowed = (trussEnabled && input?.productInterest === trussDirection) ||
    framePilotEnabled(input?.productInterest, input?.sourcePage);
  if (input?.hasConsent !== true || !allowed ||
      typeof input.retryId !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.retryId)) {
    return Response.json({ ok: false }, { status: 400 });
  }
  const details = Object.fromEntries(Object.entries(limits).map(([field, max]) => [
    field, typeof input[field] === "string" ? input[field].trim().slice(0, max) || null : null,
  ]));
  const ticket = await intakeRpc("tx_prepare", {
    p_retry: input.retryId,
    p_details: { ...details, productInterest: input.productInterest, hasConsent: true },
  });
  return ticket ? Response.json({ ok: true, ticket }, { headers: { "Cache-Control": "no-store" } })
    : Response.json({ ok: false, error: "Спроба вже завершена або застаріла. Відкрийте квіз знову." }, { status: 409 });
}
