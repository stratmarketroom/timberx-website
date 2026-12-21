import "server-only";

import {
  insertSupabaseRow,
  selectSupabaseRows,
  updateSupabaseRows,
} from "./supabase-rest";

type SharedFileResult =
  | {
      status: "ready";
      signedUrl: string;
      fileName: string;
      fileType: string | null;
    }
  | { status: "not_found" | "expired" | "revoked" | "missing_file" };

function asString(value: unknown) {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey || serviceRoleKey.includes("PASTE_")) {
    throw new Error("Supabase server configuration is missing");
  }

  return {
    url: url.replace(/\/+$/, ""),
    serviceRoleKey,
  };
}

function encodeStoragePath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

export async function createShortLivedStorageUrl(bucket: string, path: string) {
  const { url, serviceRoleKey } = getSupabaseConfig();
  const response = await fetch(
    `${url}/storage/v1/object/sign/${encodeURIComponent(bucket)}/${encodeStoragePath(path)}`,
    {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        authorization: `Bearer ${serviceRoleKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ expiresIn: 60 }),
      cache: "no-store",
    },
  );
  const responseText = await response.text();

  if (!response.ok) {
    return null;
  }

  const payload = JSON.parse(responseText) as { signedURL?: string; signedUrl?: string };
  const signedPath = payload.signedURL ?? payload.signedUrl;

  if (!signedPath) {
    return null;
  }

  return signedPath.startsWith("http") ? signedPath : `${url}/storage/v1${signedPath}`;
}

async function recordShareEvent(shareId: string, eventType: string) {
  try {
    await insertSupabaseRow({
      table: "lead_file_share_events",
      payload: {
        share_id: shareId,
        event_type: eventType,
      },
    });
  } catch (error) {
    console.error("Secure file share event insert failed", error);
  }
}

export async function openSharedFile(token: string): Promise<SharedFileResult> {
  const normalizedToken = token.trim();

  // Current links use 12 random bytes encoded as 16 base64url characters.
  // Keep the original validation range for links already sent to clients.
  if (!/^(?:[A-Za-z0-9_-]{16}|[A-Za-z0-9_-]{40,100})$/.test(normalizedToken)) {
    return { status: "not_found" };
  }

  const shareRows = await selectSupabaseRows({
    table: "lead_file_shares",
    select: "id,file_id,expires_at,revoked_at,open_count",
    filters: { token: normalizedToken },
    limit: 1,
  });
  const share = shareRows[0];
  const shareId = asString(share?.id);
  const fileId = asString(share?.file_id);
  const expiresAt = asString(share?.expires_at);

  if (!shareId || !fileId || !expiresAt) {
    return { status: "not_found" };
  }

  if (asString(share.revoked_at)) {
    await recordShareEvent(shareId, "blocked_revoked");
    return { status: "revoked" };
  }

  if (new Date(expiresAt).getTime() <= Date.now()) {
    await recordShareEvent(shareId, "blocked_expired");
    return { status: "expired" };
  }

  const fileRows = await selectSupabaseRows({
    table: "lead_files",
    select: "file_name,file_type,storage_bucket,storage_path",
    filters: { id: fileId },
    limit: 1,
  });
  const fileName = asString(fileRows[0]?.file_name);
  const fileType = asString(fileRows[0]?.file_type);
  const bucket = asString(fileRows[0]?.storage_bucket);
  const path = asString(fileRows[0]?.storage_path);

  if (!fileName || !bucket || !path) {
    await recordShareEvent(shareId, "blocked_missing_file");
    return { status: "missing_file" };
  }

  const signedUrl = await createShortLivedStorageUrl(bucket, path);

  if (!signedUrl) {
    return { status: "missing_file" };
  }

  const openedAt = new Date().toISOString();

  await updateSupabaseRows({
    table: "lead_file_shares",
    filters: { id: shareId },
    payload: {
      open_count: asNumber(share.open_count) + 1,
      last_opened_at: openedAt,
    },
  });
  await recordShareEvent(shareId, "opened");

  return { status: "ready", signedUrl, fileName, fileType };
}
