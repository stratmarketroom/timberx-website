import { getAdminActorName, isAdminAuthenticated } from "@/lib/admin/auth";
import { eventId, matchNotice } from "@/lib/integrations/sendgrid-events";
import { selectSupabaseRows } from "@/lib/lead-system/supabase-rest";

export const dynamic = "force-dynamic";
export async function GET() {
  if (!await isAdminAuthenticated()) return new Response(null, {status:401});
  const actor = await getAdminActorName();
  const since = (days: number) => "gte." + new Date(Date.now() - days * 86400000).toISOString();
  const failures = await selectSupabaseRows({
    table: "lead_events", select: "id,metadata",
    rawFilters: { event_type: "in.(sendgrid_bounce,sendgrid_dropped)", created_at: since(30) },
    order: "created_at.desc", limit: 100,
  });
  if (!failures.length) return Response.json([]);
  const failed = failures.map(row => ({
    id: String(row.id),
    ...row.metadata as {message: string; recipient: string; time: number},
  }));
  const [processed, sent] = await Promise.all([
    selectSupabaseRows({
      table: "lead_events", select: "metadata",
      rawFilters: { id: "in.(" + failed.map(f => eventId(f.message,"processed")).join(",") + ")" },
    }),
    selectSupabaseRows({
      table: "lead_events", select: "created_at,leads(public_id),address:metadata->>address,actor:metadata->>actor,subject:metadata->>subject,file:metadata->>file_name",
      rawFilters: { event_type: "in.(business_letter_sent,file_sent_via_leeloo)", created_at: since(35),
        "metadata->>address": "not.is.null" }, order: "created_at.desc",
    }),
  ]);
  const times = new Map(processed.map(row => {
    const { message, time } = row.metadata as {message: string; time: number};
    return [message, time];
  }));
  const sends = sent.map(row => ({
    time: Date.parse(String(row.created_at))/1000,
    publicId: (row.leads as {public_id?:string} | null)?.public_id ?? "",
    actor: String(row.actor), address: String(row.address), subject: String(row.subject || row.file || ""),
  }));
  const notices = failed.map(f => matchNotice(f.id, f, times.get(f.message), sends, actor)).filter(Boolean);
  return Response.json(notices);
}
