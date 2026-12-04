import { timingSafeEqual } from "node:crypto";
import {
  syncLeelooWebhookEvent,
  type LeelooWebhookEvent,
} from "@/lib/integrations/leeloo-sync";

export const runtime = "nodejs";

function safeEquals(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

function authorizeWebhook(request: Request) {
  const expectedSecret = process.env.LEELOO_WEBHOOK_SECRET?.trim();
  const requestUrl = new URL(request.url);
  const receivedSecret =
    request.headers.get("x-leeloo-webhook-secret") ?? requestUrl.searchParams.get("secret");

  return Boolean(
    expectedSecret &&
      receivedSecret &&
      !expectedSecret.includes("PASTE_") &&
      safeEquals(receivedSecret, expectedSecret),
  );
}

export async function GET() {
  return Response.json({ ok: true, integration: "leeloo-webhook" });
}

export async function POST(request: Request) {
  if (!authorizeWebhook(request)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let payload: LeelooWebhookEvent | LeelooWebhookEvent[];

  try {
    payload = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const events = Array.isArray(payload) ? payload : [payload];

  if (!events.length || events.length > 100) {
    return Response.json({ ok: false, error: "Invalid event batch size" }, { status: 400 });
  }

  try {
    const results = [];

    for (const event of events) {
      results.push(await syncLeelooWebhookEvent(event));
    }

    return Response.json({ ok: true, results });
  } catch (error) {
    console.error("Leeloo webhook sync failed", error);
    return Response.json(
      { ok: false, error: "Leeloo event could not be synchronized" },
      { status: 500 },
    );
  }
}
