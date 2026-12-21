"use client";

import {useState} from "react";
import {createBundleAction} from "@/app/admin/leads/[publicId]/actions";
import {checkUploadBatch} from "@/lib/admin/upload-batch";
import {CopyLinkButton} from "./copy-link-button";

export function FileBundle({publicId,initial,files}:{
  publicId:string; initial:string;
  files:{id:string;name:string;size:number;added:string}[];
}) {
  const [ids,setIds] = useState(()=>Array.from(new Set(initial.split(",").filter(Boolean))));
  const [busy,setBusy] = useState(false);
  const [url,setUrl] = useState("");
  const [error,setError] = useState("");
  const selected = files.filter(f=>ids.includes(f.id));
  const batch = checkUploadBatch(selected);
  const missing = selected.length!==ids.length;
  const blocked = missing || !!batch.error;
  if (!files.length) return null;
  return <section id="file-bundle" className="mb-5 scroll-mt-5 rounded-xl border border-orange-200 bg-orange-50 p-4">
    <h3 className="text-lg font-bold">Одне посилання на комплект</h3>
    <p className="mb-3 text-sm">Позначте потрібні документи. Нові файли з одного групового завантаження вже вибрані.</p>
    <form onSubmit={async e=>{
      e.preventDefault();
      if (busy || blocked || url) return;
      const data = new FormData(e.currentTarget);
      setBusy(true);
      try {
        const response = await createBundleAction(data);
        setError(response.error);
        setUrl(response.url);
      } catch {setError("Не вдалося підтвердити створення. Перевірте комплекти в розділі «Комунікація».");}
      finally { setBusy(false); }
    }}>
      <input type="hidden" name="publicId" value={publicId}/>
      <fieldset disabled={busy} className="min-w-0 space-y-3" onChange={()=>{setUrl("");setError("")}}>
        <div className="max-h-72 overflow-auto rounded-lg border border-orange-100 bg-white">
          {files.map(f=><label key={f.id} className="flex items-start gap-3 border-b border-stone-100 p-2 text-sm has-checked:bg-orange-100">
            <input type="checkbox" className="mt-1" name="fileId" value={f.id} checked={ids.includes(f.id)}
              onChange={e=>setIds(e.target.checked?[...ids,f.id]:ids.filter(id=>id!==f.id))}/>
            <span className="break-all">{f.name}<small className="block text-stone-600">{f.added} · {Math.ceil(f.size/1024)} КБ</small></span>
          </label>)}
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <strong>Вибрано {selected.length} із {files.length} · {Math.ceil(batch.total/10485.76)/100} із 50 МБ</strong>
          {!!ids.length && <button type="button" onClick={()=>{setIds([]);setError("");setUrl("")}}>Зняти вибір</button>}
        </div>
        {missing ? <p role="alert">Частина файлів недоступна. Зніміть вибір і виберіть файли знову.</p> :
          !!ids.length && batch.error && <p role="alert">{batch.error}</p>}
        <label className="block text-sm">Строк доступу
          <select className="ml-2 rounded-lg border bg-white p-2" name="days" defaultValue="7">
            {[1,3,7,14,30].map(n=><option key={n} value={n}>{n} {n===1?"день":n===3?"дні":"днів"}</option>)}
          </select>
        </label>
        {!url && <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={blocked} className="rounded-lg bg-[#F2994A] px-4 py-3 font-bold disabled:opacity-50">
            {busy?"Створюємо…":"Створити одне посилання ("+selected.length+")"}
          </button>
          <button type="button" disabled={blocked} className="font-bold text-[#954605] disabled:opacity-50" onClick={e=>{
            const days = new FormData(e.currentTarget.form!).get("days");
            window.dispatchEvent(new CustomEvent("timberx-letter-files",{detail:{ids,days,publicId}}));
          }}>Підготувати лист із комплектом</button>
        </div>}
      </fieldset>
    </form>
    {error && <p role="alert">{error}</p>}
    {url && <div role="status" className="mt-3 space-y-2 rounded-lg bg-white p-3 text-sm">
      <strong>Створено одне посилання. Файлів — {selected.length}. Клієнту ще нічого не надіслано.</strong>
      <a href={url} target="_blank" rel="noreferrer" className="block break-all underline">{url}</a>
      <CopyLinkButton value={url}/>
      <p>Керування доступом — у розділі «Комунікація» → «Комплекти документів».</p>
    </div>}
  </section>;
}
