"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "tus-js-client";
import {
  completeFileUploadAction,
  prepareFileUploadAction,
} from "@/app/admin/leads/[publicId]/actions";

const maxFileSize = 50 * 1024 * 1024;
const acceptedFileExtensions = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".heic",
  ".heif",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".csv",
  ".dwg",
  ".dxf",
  ".zip",
  ".rar",
  ".txt",
  ".rtf",
].join(",");

const fileCategories = [
  ["drawing", "Креслення"],
  ["layout", "Планування"],
  ["photo", "Фото"],
  ["technical_task", "ТЗ"],
  ["proposal", "КП"],
  ["contract", "Договір"],
  ["invoice", "Рахунок"],
  ["other", "Інше"],
] as const;

function uploadWithTus({
  file,
  endpoint,
  anonKey,
  token,
  bucket,
  storagePath,
  onProgress,
}: {
  file: File;
  endpoint: string;
  anonKey: string;
  token: string;
  bucket: string;
  storagePath: string;
  onProgress: (progress: number) => void;
}) {
  return new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint,
      retryDelays: [0, 3_000, 5_000, 10_000, 20_000],
      headers: {
        apikey: anonKey,
        "x-signature": token,
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: 6 * 1024 * 1024,
      metadata: {
        bucketName: bucket,
        objectName: storagePath,
        contentType: file.type || "application/octet-stream",
        cacheControl: "3600",
      },
      onError: reject,
      onProgress(bytesUploaded, bytesTotal) {
        onProgress(bytesTotal > 0 ? Math.round((bytesUploaded / bytesTotal) * 100) : 0);
      },
      onSuccess() {
        onProgress(100);
        resolve();
      },
    });

    upload.start();
  });
}

export function LeadFileUploadForm({
  publicId,
  defaultCategory = "other",
  submitLabel = "Додати файл",
}: {
  publicId: string;
  defaultCategory?: string;
  submitLabel?: string;
}) {
  const router = useRouter();
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const file = formData.get("file");
    const fileCategory = formData.get("fileCategory");

    if (!(file instanceof File) || !file.name) {
      setError("Оберіть файл для завантаження.");
      return;
    }

    if (file.size > maxFileSize) {
      setError("Файл завеликий. Максимальний розмір — 50 МБ.");
      return;
    }

    setError(null);
    setProgress(0);
    setIsUploading(true);

    try {
      const intent = await prepareFileUploadAction({
        publicId,
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        fileCategory: typeof fileCategory === "string" ? fileCategory : "other",
      });

      if (!intent.anonKey) {
        throw new Error("Публічний ключ Supabase не налаштований.");
      }

      await uploadWithTus({
        file,
        endpoint: intent.endpoint,
        anonKey: intent.anonKey,
        token: intent.token,
        bucket: intent.bucket,
        storagePath: intent.storagePath,
        onProgress: setProgress,
      });
      await completeFileUploadAction(intent.receipt);
      router.push(`/admin/leads/${encodeURIComponent(publicId)}?saved=file#proposal-send`);
      router.refresh();
    } catch (uploadError) {
      console.error("Lead file upload failed", uploadError);
      setError(
        uploadError instanceof Error && uploadError.message.includes("maximum allowed size")
          ? "Supabase відхилив файл через свій ліміт. У Storage Settings потрібно встановити 50 МБ."
          : "Не вдалося завантажити файл. Перевірте з’єднання та спробуйте ще раз.",
      );
      setIsUploading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 grid gap-3 border-t border-[#EEE6DC] pt-4">
      <input type="hidden" name="publicId" value={publicId} />
      <label className="grid gap-2">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8A8176]">
          Категорія файлу
        </span>
        <select
          name="fileCategory"
          defaultValue={defaultCategory}
          disabled={isUploading}
          className="h-11 w-full rounded-[9px] border border-[#D8CFC2] bg-white px-3 text-sm text-[#25201A] outline-none transition focus:border-[#F2994A]/70"
        >
          {fileCategories.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-2">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8A8176]">
          Файл
        </span>
        <input
          name="file"
          type="file"
          accept={acceptedFileExtensions}
          required
          disabled={isUploading}
          className="block w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-3 py-2 text-sm font-semibold text-[#25201A] file:mr-3 file:rounded-[7px] file:border-0 file:bg-[#F2994A] file:px-3 file:py-2 file:text-sm file:font-bold file:text-[#25170B]"
        />
        <p className="text-sm font-semibold leading-5 text-[#8A8176]">
          До 50 МБ: PDF, зображення, Word, Excel, DWG/DXF, архіви, TXT.
        </p>
      </label>
      {isUploading ? (
        <div className="rounded-[8px] border border-[#F2994A]/35 bg-[#FFF8EF] px-3 py-3" role="status">
          <div className="flex items-center justify-between gap-3 text-sm font-bold text-[#8B4B13]">
            <span>Завантаження файла</span>
            <span>{progress}%</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E8D8C5]">
            <div
              className="h-full rounded-full bg-[#F2994A] transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-2 text-xs leading-5 text-[#8A8176]">
            Не закривайте сторінку до завершення завантаження.
          </p>
        </div>
      ) : null}
      {error ? (
        <p className="rounded-[8px] border border-red-200 bg-red-50 px-3 py-3 text-sm font-semibold text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isUploading}
          className="h-11 rounded-[8px] bg-[#F2994A] px-5 text-sm font-bold text-[#25170B] transition hover:bg-[#E88935] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isUploading ? "Завантажується…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
