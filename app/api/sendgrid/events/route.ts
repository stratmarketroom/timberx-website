import { verifyEventBatch, mapDeliveryEvent } from "@/lib/integrations/sendgrid-events";
import { upsertSupabaseRows } from "@/lib/lead-system/supabase-rest";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = Buffer.from(await request.arrayBuffer());
  if (!verifyEventBatch(request.headers, body)) return new Response(null, {status: 401});
  const events: unknown = JSON.parse(body.toString("utf8"));
  if (!Array.isArray(events)) return new Response(null, {status: 400});
  const unique = new Map();
  for (const event of events) {
    const row = mapDeliveryEvent(event);
    if (row) unique.set(row.id, row);
  }
  if (unique.size) {
    try {
      await upsertSupabaseRows({ table: "lead_events", payload: [...unique.values()], onConflict: "id" });
    } catch {
      console.error("Could not save SendGrid delivery events");
      return new Response(null, {status: 503});
    }
  }
  return new Response(null, {status: 204});
}
