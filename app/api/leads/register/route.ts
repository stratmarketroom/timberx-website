import { after } from "next/server";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { intakeRpc, registerQuizEmail, updateSupabaseRows } from "@/lib/lead-system/supabase-rest";
import { isDirection } from "@/lib/lead-system/attribution";
import { quizFields } from "@/lib/lead-system/quiz-fields";
import { quizChannel, requestQuizEmail } from "@/lib/integrations/quiz-channel";

export const maxDuration = 30;

function fail(status: number) {
  return Response.json({ ok: false }, { status });
}

export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_TRUSS_PILOT !== "1" || process.env.TIMBERX_CRM_SEQUENCE !== "1" ||
      process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC !== "1" || process.env.TIMBERX_QUIZ_CONFIRM !== "1") return fail(503);
  const rate = checkRateLimit({ key: "quiz:" + getClientIp(request), limit: 5, windowMs: 600000 });
  if (!rate.allowed) return rateLimitResponse(rate);
  const input = await request.json().catch(() => null);
  const direction = input?.productInterest;
  const retry = input?.retryId;
  if (input?.hasConsent !== true || !isDirection(direction) || typeof retry !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(retry)) return fail(400);
  const details = { ...quizFields(input), productInterest: direction, hasConsent: true };
  const cta = details.sourceCta ?? "estimate_quiz";
  const headers = { "Cache-Control": "no-store" };
  try {
    if (input.channel === "telegram") {
      const ticket = await intakeRpc("tx_prepare", { p_retry: retry, p_details: details });
      if (!ticket) return fail(409);
      const { telegram } = await quizChannel(direction, cta, ticket, details);
      return Response.json({ ok: true, telegram }, { headers });
    }
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    if (input.channel !== "email" || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(400);
    const { code, ticket } = await registerQuizEmail(retry, details, email);
    if (ticket) after(async () => {
      let requested = false;
      try {
        const channel = await quizChannel(direction, cta, ticket, details);
        requested = await requestQuizEmail(channel, email);
      } catch { /* Do not log addresses, tokens or provider responses. */ }
      try {
        await updateSupabaseRows({
          table: "quiz_attempts", filters: { retry_id: retry, email_state: "queued" },
          payload: { email_state: requested ? "requested" : "failed" },
        });
      } catch { console.error("Quiz email delivery status unavailable"); }
    });
    return Response.json({ ok: true, leadPublicId: code }, { headers });
  } catch {
    return fail(503);
  }
}
