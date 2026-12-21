"use client";

import { useState } from "react";
import { sendBusinessLetterAction } from "@/app/admin/leads/[publicId]/actions";

const input = "w-full rounded-lg border border-[#D8CFC2] bg-white px-3 py-2 text-sm font-normal";
export function BusinessLetter({ publicId, recipients, files }: {
  publicId: string;
  recipients: { key: string; label: string }[];
  files: { id: string; name: string }[];
}) {
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof sendBusinessLetterAction>>>();
  return <details id="business-letter" className="mb-4 scroll-mt-5 rounded-xl border border-[#E6DACE] bg-[#FBFAF7] p-4 text-sm">
    <summary className="cursor-pointer font-bold text-[#A7500B]">Написати лист · Ділове листування</summary>
    {!recipients.length ? <p className="mt-3">Спершу підключіть email клієнта в Leeloo.</p> :
    <form className="mt-4" onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      const form = event.currentTarget;
      const data = new FormData(form);
      if (!data.has("recipient")) {
        setResult({ error: "Виберіть одержувача.", results: [] });
        return;
      }
      setResult(undefined);
      setBusy(true);
      try {
        const response = await sendBusinessLetterAction(data);
        setResult(response);
        for (const box of form.querySelectorAll<HTMLInputElement>('input[name="recipient"]')) {
          if (response.results.some(r => r.ok && r.key === box.value)) box.checked = false;
        }
        if (!response.error && response.results.every(r => r.ok)) {
          form.reset();
          setCount(0);
        }
      } catch {
        setResult({error: "Статус невідомий. Перевірте чат Leeloo перед повторним надсиланням.", results: []});
      } finally { setBusy(false); }
    }}>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <legend className="mb-2 font-semibold">Одержувачі</legend>
        <input type="hidden" name="publicId" value={publicId}/>
        {recipients.map(r => <label className="flex items-start gap-2 break-all" key={r.key}>
          <input type="checkbox" className="mt-1" name="recipient" value={r.key}/>{r.label}
        </label>)}
        <label className="block font-semibold">Тема листа<input name="subject" required maxLength={150} className={input}/></label>
        <label className="block font-semibold">Текст листа<textarea name="body" required maxLength={1500} rows={7} className={input} placeholder="Добрий день!"/></label>
        <p className="text-xs text-stone-600">Підпис команди TimberX з контактами додається автоматично. Посилання й файли необов’язкові.</p>
        {Array.from({ length: count }, (_, i) => <div key={i} className="space-y-1">
          <input name="label" aria-label={"Назва посилання " + (i+1)} placeholder="Назва посилання" maxLength={120} className={input}/>
          <input name="url" aria-label={"Адреса " + (i+1)} type="url" placeholder="https://…" className={input}/>
        </div>)}
        <div className="flex flex-wrap gap-3 font-semibold text-[#A7500B]">
          {count < 6 && <button type="button" data-add-link onClick={()=>setCount(count+1)}>+ Додати посилання</button>}
          {count > 0 && <button type="button" onClick={()=>setCount(count-1)}>Прибрати останнє</button>}
        </div>
        {files.length > 0 && <details><summary className="cursor-pointer font-semibold">Файли з активним посиланням</summary>
          {files.map(file => <label key={file.id} className="mt-2 flex gap-2 break-all"><input type="checkbox" name="share" value={file.id}/>{file.name}</label>)}
        </details>}
        <p className="text-xs">До 6 посилань разом із файлами. Перевірте доступ до матеріалів на Google Диску.</p>
        <button disabled={busy} className="rounded-lg bg-[#E88732] px-4 py-2 font-bold text-[#25201A] disabled:opacity-50">{busy ? "Передаємо…" : "Надіслати лист через Leeloo"}</button>
      </fieldset>
    </form>}
    <div role="status" className="mt-2 space-y-1 break-words">
      {result?.error && <p className="text-red-800">{result.error}</p>}
      {result?.results.map(r => <p key={r.key} className={r.ok ? "text-emerald-800" : "text-red-800"}>{r.address} · {r.status}</p>)}
    </div>
  </details>;
}
