import { kyivDateKey, kyivTimeZone } from "@/lib/admin/kyiv-time";
import "server-only";

import { createHash } from "node:crypto";
import {
  insertSupabaseRow,
  selectSupabaseRows,
} from "@/lib/lead-system/supabase-rest";

const maxIncomingFileSize = 20 * 1024 * 1024;
const allowedFileHost = "static.leeloo.ai";

type DetectedFile = {
  extension: string;
  mimeType: string;
  label: string;
};

function getSupabaseStorageConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey || serviceRoleKey.includes("PASTE_")) {
    throw new Error("Supabase server configuration is missing");
  }

  return { url, serviceRoleKey };
}

function getLeadFilesBucket() {
  return process.env.SUPABASE_LEAD_FILES_BUCKET ?? "lead-files";
}

function encodeStoragePath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

function hasPrefix(bytes: Uint8Array, prefix: number[]) {
  return prefix.every((value, index) => bytes[index] === value);
}

function containsUtf16Le(buffer: Buffer, value: string) {
  return buffer.includes(Buffer.from(value, "utf16le"));
}

function detectFile(buffer: Buffer, responseContentType: string | null, sourceUrl: URL): DetectedFile {
  if (hasPrefix(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    if (containsUtf16Le(buffer, "WordDocument")) {
      return { extension: "doc", mimeType: "application/msword", label: "Документ Word" };
    }
    if (containsUtf16Le(buffer, "Workbook") || containsUtf16Le(buffer, "Book")) {
      return { extension: "xls", mimeType: "application/vnd.ms-excel", label: "Таблиця Excel" };
    }
    if (containsUtf16Le(buffer, "PowerPoint Document")) {
      return { extension: "ppt", mimeType: "application/vnd.ms-powerpoint", label: "Презентація PowerPoint" };
    }
    return { extension: "doc", mimeType: "application/msword", label: "Документ Word" };
  }

  if (hasPrefix(buffer, [0x25, 0x50, 0x44, 0x46])) {
    return { extension: "pdf", mimeType: "application/pdf", label: "PDF від клієнта" };
  }

  if (hasPrefix(buffer, [0x50, 0x4b, 0x03, 0x04])) {
    if (buffer.includes(Buffer.from("word/"))) {
      return {
        extension: "docx",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        label: "Документ Word",
      };
    }
    if (buffer.includes(Buffer.from("xl/"))) {
      return {
        extension: "xlsx",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        label: "Таблиця Excel",
      };
    }
    if (buffer.includes(Buffer.from("ppt/"))) {
      return {
        extension: "pptx",
        mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        label: "Презентація PowerPoint",
      };
    }
    return { extension: "zip", mimeType: "application/zip", label: "Архів від клієнта" };
  }

  if (hasPrefix(buffer, [0x89, 0x50, 0x4e, 0x47])) {
    return { extension: "png", mimeType: "image/png", label: "Зображення від клієнта" };
  }
  if (hasPrefix(buffer, [0xff, 0xd8, 0xff])) {
    return { extension: "jpg", mimeType: "image/jpeg", label: "Зображення від клієнта" };
  }
  if (buffer.subarray(0, 6).toString("ascii") === "GIF87a" || buffer.subarray(0, 6).toString("ascii") === "GIF89a") {
    return { extension: "gif", mimeType: "image/gif", label: "Зображення від клієнта" };
  }
  if (buffer.subarray(0, 5).toString("ascii") === "{\\rtf") {
    return { extension: "rtf", mimeType: "application/rtf", label: "Документ RTF" };
  }

  const sourceExtension = sourceUrl.pathname.toLowerCase().match(/\.([a-z0-9]{1,8})$/)?.[1];
  const safeExtensions = new Set(["pdf", "doc", "docx", "xls", "xlsx", "csv", "txt", "rtf", "jpg", "jpeg", "png", "webp", "zip", "rar"]);
  const extension = sourceExtension && safeExtensions.has(sourceExtension) ? sourceExtension : "bin";

  return {
    extension,
    mimeType: responseContentType?.split(";")[0]?.trim() || "application/octet-stream",
    label: "Файл від клієнта",
  };
}

function buildDisplayName(file: DetectedFile, createdAt: string | null) {
  const date = createdAt && !Number.isNaN(new Date(createdAt).getTime())
    ? new Intl.DateTimeFormat("uk-UA", { timeZone: kyivTimeZone, day: "2-digit", month: "2-digit", year: "numeric" })
        .format(new Date(createdAt))
        .replaceAll(".", "-")
    : kyivDateKey();

  return `${file.label} ${date}.${file.extension}`;
}

async function uploadToLeadFilesStorage(storagePath: string, buffer: Buffer, mimeType: string) {
  const { url, serviceRoleKey } = getSupabaseStorageConfig();
  const bucket = getLeadFilesBucket();
  const body = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
  const response = await fetch(
    `${url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeStoragePath(storagePath)}`,
    {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        authorization: `Bearer ${serviceRoleKey}`,
        "content-type": mimeType,
        "x-upsert": "false",
      },
      body,
    },
  );

  if (!response.ok && response.status !== 409) {
    throw new Error(`Leeloo attachment storage upload failed: ${response.status}`);
  }

  return bucket;
}

export async function importLeelooAttachment({
  clientId,
  fileUrl,
  createdAt,
}: {
  clientId: string;
  fileUrl: string;
  createdAt: string | null;
}) {
  const parsedUrl = new URL(fileUrl);

  if (parsedUrl.protocol !== "https:" || parsedUrl.hostname !== allowedFileHost) {
    throw new Error("Unsupported Leeloo attachment URL");
  }

  const sourceExternalId = createHash("sha256").update(parsedUrl.toString()).digest("hex");
  const existing = await selectSupabaseRows({
    table: "lead_files",
    select: "id",
    filters: { source: "leeloo", source_external_id: sourceExternalId },
    limit: 1,
  });

  if (existing.length) {
    return { imported: false, duplicate: true } as const;
  }

  const response = await fetch(parsedUrl, { redirect: "follow", cache: "no-store" });

  if (!response.ok) {
    throw new Error(`Leeloo attachment download failed: ${response.status}`);
  }

  const declaredSize = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredSize) && declaredSize > maxIncomingFileSize) {
    throw new Error("Leeloo attachment is too large");
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length || buffer.length > maxIncomingFileSize) {
    throw new Error("Leeloo attachment has invalid size");
  }

  const detected = detectFile(buffer, response.headers.get("content-type"), parsedUrl);
  const displayName = buildDisplayName(detected, createdAt);
  const storagePath = `leeloo/${clientId}/${sourceExternalId}.${detected.extension}`;
  const bucket = await uploadToLeadFilesStorage(storagePath, buffer, detected.mimeType);

  await insertSupabaseRow({
    table: "lead_files",
    payload: {
      client_id: clientId,
      lead_id: null,
      file_name: displayName,
      file_type: detected.mimeType,
      file_size: buffer.length,
      storage_bucket: bucket,
      storage_path: storagePath,
      file_category: "other",
      source: "leeloo",
      source_external_id: sourceExternalId,
      uploaded_by: "client",
    },
  });

  return { imported: true, duplicate: false, fileName: displayName } as const;
}

export async function syncLeelooClientAttachments(clientId: string) {
  const rows = await selectSupabaseRows({
    table: "integration_webhook_events",
    select: "id,payload,created_at",
    filters: { provider: "leeloo", client_id: clientId, status: "processed" },
    order: "created_at.asc",
    limit: 500,
  });
  let imported = 0;

  for (const row of rows) {
    const payload = row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
      ? row.payload as Record<string, unknown>
      : null;
    const data = payload?.data && typeof payload.data === "object" && !Array.isArray(payload.data)
      ? payload.data as Record<string, unknown>
      : null;
    const fileUrl = typeof data?.file_url === "string" ? data.file_url : null;

    if (!fileUrl) {
      continue;
    }

    const result = await importLeelooAttachment({
      clientId,
      fileUrl,
      createdAt: typeof data?.created_at === "string"
        ? data.created_at
        : typeof row.created_at === "string" ? row.created_at : null,
    });
    imported += result.imported ? 1 : 0;
  }

  return { imported };
}
