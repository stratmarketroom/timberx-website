import { timingSafeEqual } from "node:crypto";

import { reconcileLeelooDeals } from "@/lib/integrations/leeloo-reconciliation";

export const runtime = "nodejs";
export const maxDuration = 60;

function safeEquals(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const authorization = request.headers.get("authorization")?.trim();

  return Boolean(
    secret &&
      authorization &&
      !secret.includes("PASTE_") &&
      safeEquals(authorization, `Bearer ${secret}`),
  );
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const requestUrl = new URL(request.url);
  const reverseSyncEnabled = process.env.LEELOO_REVERSE_SYNC_ENABLED === "true";
  const dryRun = requestUrl.searchParams.get("dry_run") === "1";

  if (!reverseSyncEnabled && !dryRun) {
    return Response.json({ ok: true, enabled: false, skipped: true });
  }

  try {
    const result = await reconcileLeelooDeals({ apply: reverseSyncEnabled && !dryRun });
    return Response.json({ ok: true, enabled: reverseSyncEnabled, result });
  } catch (error) {
    console.error("Leeloo reconciliation failed", error);
    return Response.json(
      { ok: false, error: "Leeloo reconciliation could not be completed" },
      { status: 500 },
    );
  }
}
