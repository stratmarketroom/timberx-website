import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin/auth";
import { openAdminLeadLeelooChat } from "@/lib/admin/leads";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ publicId: string }> },
) {
  const { publicId } = await params;

  if (!(await isAdminAuthenticated())) {
    return NextResponse.redirect(new URL("/admin/leads?auth=invalid", request.url), 303);
  }

  try {
    const key = process.env.TIMBERX_CRM_MULTI_CHANNEL_SYNC === "1" && request.headers.get("content-type")?.includes("form")
      ? String((await request.formData()).get("recipient") ?? "")
      : "";
    const { chatUrl } = await openAdminLeadLeelooChat(publicId, key);

    return NextResponse.redirect(chatUrl, 303);
  } catch (error) {
    console.error("Admin Leeloo chat open failed", error);
    return NextResponse.redirect(
      new URL(`/admin/leads/${encodeURIComponent(publicId)}?integrationError=leeloo_unavailable`, request.url),
      303,
    );
  }
}
