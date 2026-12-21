"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "tus-js-client";
import {
  completeFileUploadAction,
  prepareFileUploadAction,
} from "@/app/admin/leads/[publicId]/actions";

import { checkUploadBatch, uploadExtensions } from "@/lib/admin/upload-batch";

export const acceptedFileExtensions = Array.from(uploadExtensions, ext => "." + ext).join(",");
const sizeLabel = (bytes: number) => (Math.ceil(bytes / 1048576 * 100) / 100).toLocaleString("uk-UA") + " МБ";

export const fileCategories = [
  ["drawing", "Креслення"],
  ["layout", "Планування"],
  ["photo", "Фото"],
  ["technical_task", "ТЗ"],
  ["proposal", "КП"],
  ["contract", "Договір"],
  ["invoice", "Рахунок"],
  ["other", "Інше"],
] as const;

export function uploadWithTus({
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

  const [files, setFiles] = useState<File[]>([]);
  const [savedIds,setSavedIds] = useState<string[]>([]);
  const completed = savedIds.length;
  const [fileProgress,setFileProgress] = useState(0);
  const [pendingReceipt, setPendingReceipt] = useState("");
  const batch = checkUploadBatch(files);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isUploading || batch.error) return;
    const form = event.currentTarget;
    const category = form.elements.namedItem("fileCategory");
    const fileCategory = category instanceof HTMLSelectElement ? category.value : defaultCategory;
    setError(null);
    setProgress(0);
    setFileProgress(pendingReceipt?100:0);
    setIsUploading(true);
    const ids = [...savedIds];
    let index = completed;
    let receipt = pendingReceipt;
    let bytes = files.slice(0, index).reduce((sum, file) => sum + file.size, 0);
    try {
      const first = index + (receipt ? 1 : 0);
      const intents = first === files.length ? [] : await prepareFileUploadAction({
        publicId, fileCategory,
        files: files.slice(first).map(({ name, size, type }) => ({ name, size, type })),
      });
      for (; index < files.length; index++) {
        const file = files[index];
        if (!receipt) {
          const intent = intents[index - first];
          if (!intent.anonKey) throw new Error("Missing storage configuration");
          await uploadWithTus({
            ...intent, file,
            onProgress: percent => {
              setFileProgress(percent);
              setProgress(Math.floor((bytes * 100 + file.size * percent) / batch.total));
            },
          });
          receipt = intent.receipt;
        }
        const {fileId} = await completeFileUploadAction(receipt, index === files.length - 1);
        ids.push(fileId);
        receipt = "";
        bytes += file.size;
        setSavedIds([...ids]);
        setFileProgress(0);
      }
      form.reset();
      setFiles([]);
      setSavedIds([]);
      setPendingReceipt("");
      const saved = files.length > 1 ? "files" : "file";
      const destination = ids.length>1 ? "&bundle="+ids.join(",")+"#file-bundle" : "#proposal-send";
      router.push(`/admin/leads/${encodeURIComponent(publicId)}?saved=${saved}${destination}`);
      router.refresh();
    } catch {
      setPendingReceipt(receipt);
      setError(`Збережено ${index} із ${files.length}. Не вдалося додати «${files[index]?.name}». Перевірте з’єднання й повторіть спробу.`);
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 grid gap-3 border-t border-[#EEE6DC] pt-4">
      <input type="hidden" name="publicId" value={publicId} />
      <label className="grid gap-2">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8A8176]">
          Категорія для всіх вибраних файлів
        </span>
        <select
          name="fileCategory"
          defaultValue={defaultCategory}
          disabled={isUploading || completed > 0 || Boolean(pendingReceipt)}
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
          Файли
        </span>
        <input
          name="file"
          type="file"
          accept={acceptedFileExtensions}
          multiple
          onChange={event => {
            const selected = Array.from(event.currentTarget.files ?? []);
            if (selected.length) {
              setFiles(selected);
              setSavedIds([]);
              setPendingReceipt("");
              setError(null);
            }
          }}
          disabled={isUploading}
          className="block w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-3 py-2 text-sm font-semibold text-[#25201A] file:mr-3 file:rounded-[7px] file:border-0 file:bg-[#F2994A] file:px-3 file:py-2 file:text-sm file:font-bold file:text-[#25170B]"
        />
        <p className="text-sm font-semibold leading-5 text-[#8A8176]">
          До 50 МБ разом за одне завантаження. PDF, зображення, Word, Excel, DWG/DXF, архіви, TXT.
        </p>
      </label>
      {files.length > 0 && <div className="grid gap-2 text-sm">
        <strong aria-live="polite">Вибрано {files.length} · {sizeLabel(batch.total)} із 50 МБ</strong>
        <ul className="max-h-52 overflow-auto">
          {files.map((file, i) => <li key={i} className="flex items-center justify-between gap-2 py-1">
            <span className="break-all">{file.name} · {sizeLabel(file.size)}</span>
            <span className={i<completed?"text-green-800":error && i===completed?"text-red-800":"text-stone-600"}>
              {i<completed?"✓ Збережено в CRM":i===completed && isUploading?
                (fileProgress===100?"Зберігаємо…":fileProgress+"%"):i===completed && error?
                (pendingReceipt?"Збереження не підтверджено":"Помилка завантаження"):"Ще не завантажено"}
            </span>
            {i >= completed &&
              !isUploading && !pendingReceipt && <button type="button" className="text-[#A7500B]"
                aria-label={"Прибрати " + file.name} onClick={event => {
                  const input = event.currentTarget.form?.elements.namedItem("file");
                  if (input instanceof HTMLInputElement) input.value = "";
                  setFiles(files.filter((_, n) => n !== i));
                  setError(null);
                }}>Прибрати</button>}
          </li>)}
        </ul>
        {batch.error && <p role="alert" className="text-red-700">{batch.error}</p>}
        {batch.tooLarge && <button type="button" className="text-left font-semibold text-[#A7500B]" onClick={() => {
          const letter = document.querySelector<HTMLDetailsElement>("#business-letter");
          if (!letter) return;
          letter.open = true;
          if (!letter.querySelector('[name="url"]')) letter.querySelector<HTMLButtonElement>("[data-add-link]")?.click();
          requestAnimationFrame(() => {
            letter.scrollIntoView({ block: "start" });
            letter.querySelector<HTMLInputElement>('[name="url"]')?.focus();
          });
        }}>Додати посилання до листа →</button>}
      </div>}
      {isUploading ? (
        <div className="rounded-[8px] border border-[#F2994A]/35 bg-[#FFF8EF] px-3 py-3" role="status">
          <div className="flex items-center justify-between gap-3 text-sm font-bold text-[#8B4B13]">
            <span>Завантаження · {Math.min(completed + 1, files.length)} з {files.length}</span>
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
          disabled={isUploading || Boolean(batch.error) || completed === files.length}
          className="h-11 rounded-[8px] bg-[#F2994A] px-5 text-sm font-bold text-[#25170B] transition hover:bg-[#E88935] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isUploading ? "Завантажується…" : error ? "Повторити спробу" : files.length > 1 ? "Додати файли одним комплектом" : submitLabel}
        </button>
      </div>
    </form>
  );
}
