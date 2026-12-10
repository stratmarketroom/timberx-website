import { timingSafeEqual } from "node:crypto";
import {
  syncLeelooWebhookEvent,
  type LeelooWebhookEvent,
} from "@/lib/integrations/leeloo-sync";

export const runtime = "nodejs";

const webhookEnvelopeKeys = ["events", "event", "payload", "body", "items"] as const;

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function extractWebhookEvents(payload: unknown, depth = 0): LeelooWebhookEvent[] {
  if (depth > 4) {
    return [];
  }

  if (Array.isArray(payload)) {
    return payload.flatMap((item) => extractWebhookEvents(item, depth + 1));
  }

  if (!isRecord(payload)) {
    return [];
  }

  if (typeof payload.type === "string" && isRecord(payload.data)) {
    return [payload as LeelooWebhookEvent];
  }

  if (typeof payload.type === "string" && Array.isArray(payload.data)) {
    return payload.data
      .filter(isRecord)
      .map((data) => ({ type: payload.type, data }));
  }

  for (const key of webhookEnvelopeKeys) {
    if (key in payload) {
      const events = extractWebhookEvents(payload[key], depth + 1);

      if (events.length) {
        return events;
      }
    }
  }

  const keyedEvents = Object.entries(payload).flatMap(([type, data]) => {
    if (/^[A-Z][A-Z_]+$/.test(type) && isRecord(data)) {
      return [{ type, data } satisfies LeelooWebhookEvent];
    }

    return extractWebhookEvents(data, depth + 1);
  });

  return keyedEvents;
}

export async function GET() {
  return Response.json({ ok: true, integration: "leeloo-webhook" });
}

export async function POST(request: Request) {
  if (!authorizeWebhook(request)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const events = extractWebhookEvents(payload);

  if (!events.length || events.length > 100) {
    console.error("Invalid Leeloo webhook payload shape", {
      isArray: Array.isArray(payload),
      keys: isRecord(payload) ? Object.keys(payload).slice(0, 20) : [],
    });
    return Response.json({ ok: false, error: "Invalid event batch size" }, { status: 400 });
  }

  try {
    const results = [];
    let hasFailures = false;

    for (const event of events) {
      try {
        results.push(await syncLeelooWebhookEvent(event));
      } catch (error) {
        hasFailures = true;
        console.error("Leeloo webhook event sync failed", {
          type: typeof event.type === "string" ? event.type : "unknown",
          error,
        });
        results.push({
          ok: false,
          type: typeof event.type === "string" ? event.type : null,
          error: "Leeloo event could not be synchronized",
        });
      }
    }

    return Response.json(
      { ok: !hasFailures, results },
      { status: hasFailures ? 500 : 200 },
    );
  } catch (error) {
    console.error("Leeloo webhook sync failed", error);
    return Response.json(
      { ok: false, error: "Leeloo event could not be synchronized" },
      { status: 500 },
    );
  }
}
