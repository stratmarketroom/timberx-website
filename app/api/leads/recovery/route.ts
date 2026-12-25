import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { intakeRpc } from "@/lib/lead-system/supabase-rest";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export async function POST(request: Request) {
  const rate = checkRateLimit({ key: "quiz-recovery:" + getClientIp(request), limit: 90, windowMs: 600000 });
  if (!rate.allowed) return rateLimitResponse(rate);
  const input = await request.json().catch(() => null);
  const email = typeof input?.email === "string" ? input.email.trim() : null;
  if (typeof input?.retryId !== "string" || !uuid.test(input.retryId) ||
      typeof input.ticket !== "string" || !input.ticket.startsWith("Q-") || !uuid.test(input.ticket.slice(2)) ||
      (input.email !== undefined && (!email || email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)))) {
    return Response.json({ ok: false }, { status: 400 });
  }
  try {
    const status = await intakeRpc("tx_quiz_recovery", {
      p_retry: input.retryId, p_ticket: input.ticket.slice(2), p_email: email,
    });
    return Response.json({ status }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
