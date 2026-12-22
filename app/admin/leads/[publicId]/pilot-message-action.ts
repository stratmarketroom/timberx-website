"use server";
import {
  pilotMessage,
  pilotMailEnabled,
  pilotFileWritesEnabled,
  type Attempt,
} from "@/lib/admin/pilot-message";
import {
  getAdminLeadDetails,
  deleteAdminLeadFile,
  prepareAdminLeadFileUploads,
  completeAdminLeadFileUpload,
} from "@/lib/admin/leads";
import { getAdminActorName } from "@/lib/admin/auth";
import type { Draft } from "@/lib/admin/message-preview";
export async function checkOrSend(
  code: string,
  draft: Draft,
  version: string | null,
  attempt: Attempt,
  send: boolean,
) {
  try {
    return await pilotMessage(code, draft, version, attempt, send);
  } catch (e) {
    const reason = e instanceof Error ? e.message : "";
    if (!send) {
      if (reason === "missing-file")
        return {
          error:
            "Вкладення недоступне. Оновіть картку або зніміть вибір файла.",
        };
      if (reason === "recipients")
        return { error: "Одержувач недоступний. Перевірте вибрані канали." };
      if (reason === "file-format")
        return { error: "Перевірте формат і розмір вибраних файлів." };
      if (reason === "origin")
        return { error: "Не вдалося створити захищене посилання на файли." };
    }
    return {
      error: send
        ? "Передачу не підтверджено. Не повторюйте до перевірки журналу."
        : reason === "storage"
          ? "Не вдалося підтвердити файл у сховищі. Оновіть картку."
          : reason === "length"
            ? "Скоротіть повідомлення з посиланнями до 2000 символів."
            : reason === "contacts"
              ? "Контакти змінилися. Оновіть картку."
              : reason.startsWith("Скоротіть")
                ? reason
                : "Не вдалося перевірити повідомлення. Спробуйте ще раз.",
    };
  }
}
export async function pilotFile(code: string, id: string, remove: boolean) {
  if (!(await pilotMailEnabled()) || !/^TX-\d+$/.test(code)) return null;
  const lead = await getAdminLeadDetails(code);
  const file = lead?.files.find((x) => x.id === id);
  if (!file || !lead || lead.isArchived) return null;
  if (!remove) return file.signedUrl;
  if (!pilotFileWritesEnabled() || lead.fileProtection[id]) return null;
  const result = await deleteAdminLeadFile({
    publicId: code,
    fileId: id,
    actorName: await getAdminActorName(),
  });
  return result.deleted ? "deleted" : null;
}

export async function preparePilotFile(
  code: string,
  file: { name: string; size: number; type: string },
  category: string,
) {
  if (
    !(await pilotMailEnabled()) ||
    !pilotFileWritesEnabled() ||
    !/^TX-\d+$/.test(code) ||
    file.size > 50_000_000
  )
    throw Error("Доступ закритий.");
  return prepareAdminLeadFileUploads(
    {
      publicId: code,
      files: [{ name: file.name, size: file.size, type: file.type }],
      fileCategory: category,
    },
    true,
  );
}
export async function completePilotFile(code: string, receipt: string) {
  if (
    !(await pilotMailEnabled()) ||
    !pilotFileWritesEnabled() ||
    !/^TX-\d+$/.test(code)
  )
    throw Error("Доступ закритий.");
  return completeAdminLeadFileUpload(
    { receipt, actorName: await getAdminActorName() },
    code,
  );
}
