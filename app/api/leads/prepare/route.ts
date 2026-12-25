import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { intakeRpc } from "@/lib/lead-system/supabase-rest";
import { isDirection } from "@/lib/lead-system/attribution";

import { quizFields } from "@/lib/lead-system/quiz-fields";

export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_TRUSS_PILOT !== "1" || process.env.TIMBERX_CRM_SEQUENCE !== "1" ||
      process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC !== "1" || process.env.TIMBERX_QUIZ_CONFIRM !== "1") {
    return Response.json({ ok: false }, { status: 503 });
  }
  const rate = checkRateLimit({ key: "quiz:" + getClientIp(request), limit: 5, windowMs: 600000 });
  if (!rate.allowed) return rateLimitResponse(rate);
  const input = await request.json().catch(() => null);
  if (input?.hasConsent !== true || !isDirection(input.productInterest) ||
      typeof input.retryId !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.retryId)) {
    return Response.json({ ok: false }, { status: 400 });
  }
  const details = quizFields(input);
  const ticket = await intakeRpc("tx_prepare", {
    p_retry: input.retryId,
    p_details: { ...details, productInterest: input.productInterest, hasConsent: true },
  });
  return ticket ? Response.json({ ok: true, ticket }, { headers: { "Cache-Control": "no-store" } })
    : Response.json({ ok: false, error: "Спроба вже завершена або застаріла. Відкрийте квіз знову." }, { status: 409 });
}
