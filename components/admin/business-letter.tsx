"use client";

import { useEffect, useState } from "react";
import { sendBusinessLetterAction, prepareFileUploadAction, completeFileUploadAction } from "@/app/admin/leads/[publicId]/actions";
import { acceptedFileExtensions, fileCategories, uploadWithTus } from "./lead-file-upload-form";
import { checkUploadBatch } from "@/lib/admin/upload-batch";

type Entry = {file: File; category: string; receipt?: string; fileId?: string; percent?: number; failed?: boolean};
const mb = (size:number) => (Math.ceil(size / 1048576 * 100) / 100).toLocaleString("uk-UA")+" МБ";

const input = "w-full rounded-lg border border-[#D8CFC2] bg-white px-3 py-2 text-sm font-normal";
export function BusinessLetter({ publicId, recipients, files }: {
  publicId: string;
  recipients: { key: string; label: string }[];
  files: { id: string; name: string; size:number; category:string }[];
}) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof sendBusinessLetterAction>>>();
  const [busy, setBusy] = useState(false);
  const [selectedKeys,setSelectedKeys] = useState<string[]>([]);
  useEffect(()=>{
    function choose(event:Event) {
      const {publicId:id,recipient} = (event as CustomEvent<{publicId:string;recipient:string}>).detail;
      if(id!==publicId || !recipients.some(r=>r.key===recipient)) return;
      if(busy) {window.alert("Дочекайтеся завершення надсилання.");return;}
      if(selectedKeys.some(k=>k!==recipient) && !window.confirm("Замінити одержувачів у чернетці на "+recipients.find(r=>r.key===recipient)?.label+"?")) return;
      setSelectedKeys([recipient]);
      setResult(undefined);
      const panel=document.querySelector<HTMLDetailsElement>("#business-letter");
      if (panel) {
        panel.open=true;
        panel.querySelector<HTMLInputElement>('[name="subject"]')?.focus({preventScroll:true});
        panel.scrollIntoView({block:"start"});
      }
    }
    window.addEventListener("timberx-contact-letter",choose);
    return ()=>window.removeEventListener("timberx-contact-letter",choose);
  },[busy,publicId,recipients,selectedKeys]);
  const [count, setCount] = useState(0);
  const [queue,setQueue] = useState<Entry[]>([]);
  const [chosen,setChosen] = useState<string[]>([]);
  const [progress,setProgress] = useState("");
  const [days,setDays] = useState("7");
  useEffect(()=>{
    function prepare(event:Event) {
      const detail = (event as CustomEvent<{ids:string[];days:string;publicId:string}>).detail;
      const panel = document.querySelector<HTMLDetailsElement>("#business-letter");
      if (!panel || detail.publicId!==publicId || busy) return;
      panel.open = true;
      if (panel.querySelector("form")) {
        const ids = detail.ids.filter(id=>!queue.some(q=>q.fileId===id));
        if ((queue.length || chosen.some(id=>!ids.includes(id))) &&
          !window.confirm("Замінити поточний вибір файлів у чернетці листа на вибраний комплект?")) return;
        setQueue([]);
        setChosen(detail.ids);
        setDays(detail.days);
        setResult(undefined);
        const picker = panel.querySelector<HTMLDetailsElement>("form details");
        if (picker) picker.open = true;
      }
      requestAnimationFrame(()=>panel.scrollIntoView({block:"start"}));
    }
    window.addEventListener("timberx-letter-files",prepare);
    return ()=>window.removeEventListener("timberx-letter-files",prepare);
  },[busy,chosen,publicId,queue]);
  const available = files.filter(f=>!queue.some(q=>q.fileId===f.id));
  const selected = available.filter(f=>chosen.includes(f.id));
  const all = [...selected,...queue.map(q=>q.file)];
  const batch = checkUploadBatch(all);
  const problem = selected.length !== chosen.length ? "Склад файлів змінився. Оновіть картку." :
    all.length && count>5 ? "Для комплекту залиште до 5 зовнішніх посилань." : all.length ? batch.error : "";
  function update(index:number, changes:Partial<Entry>) {
    setQueue(prev=>prev.map((q,i)=>i===index?{...q,...changes}:q));
  }
  return <details id="business-letter" className="mb-4 scroll-mt-5 rounded-xl border border-[#E6DACE] bg-[#FBFAF7] p-4 text-sm">
    <summary className="cursor-pointer font-bold text-[#A7500B]">Написати лист · Ділове листування</summary>
    {!recipients.length ? <p className="mt-3">Спершу підключіть email клієнта в Leeloo.</p> :
    <form className="mt-4" onSubmit={async event => {
      event.preventDefault();
      if (busy || problem) return;
      const form = event.currentTarget;
      const data = new FormData(form);
      if (!data.has("recipient")) {
        setResult({ error: "Виберіть одержувача.", results: [] });
        return;
      }
      setResult(undefined);
      setBusy(true);
      let sending = false;
      let current = queue.findIndex(q=>!q.fileId);
      setQueue(prev=>prev.map(q=>({...q,failed:false,percent:undefined})));
      try {
        const pending = queue.filter(q=>!q.fileId && !q.receipt);
        setProgress("Готуємо файли…");
        const intents = pending.length ? await prepareFileUploadAction({publicId,fileCategory:"other",
          files:pending.map(({file,category})=>({name:file.name,size:file.size,type:file.type,category}))}) : [];
        for (const [i,q] of queue.entries()) {
          let {fileId,receipt} = q;
          if (!fileId) {
            current = i;
            update(i,{percent:0});
            if (!receipt) {
              const intent = intents[pending.indexOf(q)];
              if (!intent?.anonKey) throw new Error();
              await uploadWithTus({...intent,file:q.file,onProgress:p=>{
                update(i,{percent:p});
                setProgress("Файл "+(i+1)+" з "+queue.length+" · "+p+"%");
              }});
              receipt = intent.receipt;
              update(i,{receipt});
            }
            fileId = (await completeFileUploadAction(receipt,false)).fileId;
            if (!fileId) throw new Error();
            update(i,{fileId});
          }
          data.append("fileId",fileId);
        }
        sending = true;
        setProgress("Передаємо…");
        const response = await sendBusinessLetterAction(data);
        setResult(response);
        setSelectedKeys(prev=>prev.filter(k=>!response.results.some(r=>r.ok && r.key===k)));
        if (!response.error && response.results.every(r => r.ok)) {
          form.reset();
          setCount(0);
          setQueue([]);
          setChosen([]);
          setDays("7");
        }
      } catch {
        if (!sending && current>=0) update(current,{failed:true});
        setResult({error: sending ? "Зв’язок перервався. Повідомлення могло бути надіслане." : "Не вдалося завантажити всі файли. Лист не надіслано. Спробуйте ще раз.", results: []});
      } finally { setBusy(false); }
    }}>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <legend className="mb-2 font-semibold">Одержувачі</legend>
        <input type="hidden" name="publicId" value={publicId}/>
        {recipients.map(r => <label className="flex items-start gap-2 break-all" key={r.key}>
          <input type="checkbox" className="mt-1" name="recipient" value={r.key}
            checked={selectedKeys.includes(r.key)}
            onChange={e=>setSelectedKeys(e.target.checked?[...selectedKeys,r.key]:selectedKeys.filter(k=>k!==r.key))}/>{r.label}
        </label>)}
        <label className="block font-semibold">Тема листа<input name="subject" required maxLength={150} className={input}/></label>
        <label className="block font-semibold">Текст листа<textarea name="body" required maxLength={1500} rows={7} className={input} placeholder="Добрий день!"/></label>
        <p className="text-xs text-stone-600">Підпис команди TimberX з контактами додається автоматично. Посилання й файли необов’язкові.</p>
        {Array.from({ length: count }, (_, i) => <div key={i} className="space-y-1">
          <input name="label" aria-label={"Назва посилання " + (i+1)} placeholder="Назва посилання" maxLength={120} className={input}/>
          <input name="url" aria-label={"Адреса " + (i+1)} type="url" placeholder="https://…" className={input}/>
        </div>)}
        <div className="flex flex-wrap gap-3 font-semibold text-[#A7500B]">
          {count < (all.length ? 5 : 6) && <button type="button" data-add-link onClick={()=>setCount(count+1)}>+ Додати посилання</button>}
          {count > 0 && <button type="button" onClick={()=>setCount(count-1)}>Прибрати останнє</button>}
        </div>
        <label className="block font-semibold">Додати файли з комп’ютера
          <input type="file" multiple accept={acceptedFileExtensions} className={input} onChange={e=>{
            const added = Array.from(e.target.files??[]).map(file=>({file,category:file.type.startsWith("image/")?"photo":"other"}));
            setQueue(prev=>[...prev,...added]);
            e.target.value="";
          }}/>
        </label>
        {queue.map((q,i)=><div key={i} className="rounded-lg bg-white p-2">
          <p className="break-all">{q.file.name} · {mb(q.file.size)}</p>
          <p className={q.fileId?"text-green-800":q.failed?"text-red-800":"text-stone-600"}>
            {q.fileId?"✓ Збережено в CRM":q.failed?(q.receipt?"Не підтверджено збереження в CRM":"Помилка завантаження"):
              q.receipt?"Зберігаємо в CRM…":q.percent!==undefined?"Завантаження · "+q.percent+"%":"Ще не завантажено"}
          </p>
          <div className="mt-1 flex gap-2">
            <select className={input} aria-label={"Категорія "+q.file.name} disabled={!!q.receipt} value={q.category} onChange={e=>update(i,{category:e.target.value})}>
              {fileCategories.map(([v,label])=><option key={v} value={v}>{label}</option>)}
            </select>
            <button type="button" onClick={()=>setQueue(prev=>prev.filter((_,j)=>j!==i))}>Прибрати</button>
          </div>
        </div>)}
        {!!available.length && <details><summary className="cursor-pointer font-semibold">Вибрати з картки ({selected.length})</summary>
          {available.map(f=><label key={f.id} className="mt-2 flex gap-2 break-all">
            <input type="checkbox" name="fileId" value={f.id} checked={chosen.includes(f.id)}
              onChange={e=>setChosen(e.target.checked?[...chosen,f.id]:chosen.filter(id=>id!==f.id))}/>
            {f.name} · {f.category} · {mb(f.size)}</label>)}
        </details>}
        {!!selected.length && <ul>{selected.map(f=><li key={f.id} className="break-all text-green-800">✓ {f.name} · Уже в CRM</li>)}</ul>}
        <p>Файлів у комплекті — {all.length} · {mb(batch.total)} із 50 МБ</p>
        {!!all.length && <p className="font-semibold">У CRM збережено {selected.length+queue.filter(q=>q.fileId).length} із {all.length}. У листі буде одне посилання на комплект без вкладень.</p>}
        {!!all.length && <label className="block">Одне посилання для всіх одержувачів. Строк доступу
          <select name="days" value={days} onChange={e=>setDays(e.target.value)} className={input}>
            {[1,3,7,14,30].map(d=><option key={d} value={d}>{d} {d===1?"день":d===3?"дні":"днів"}</option>)}
          </select></label>}
        {problem && <p role="alert" className="text-red-800">{problem}</p>}
        {!!all.length && <button type="button" className="block text-[#A7500B]" onClick={()=>{setQueue([]);setChosen([])}}>Прибрати всі файли з листа</button>}
        <p className="text-xs">До 6 посилань разом із комплектом. Для матеріалів понад 50 МБ додайте посилання на хмарне сховище.</p>
        {selectedKeys.length>0 && <p className="break-all rounded-lg bg-white p-2 text-sm font-semibold">Кому — {recipients.filter(r=>selectedKeys.includes(r.key)).map(r=>r.label).join(" • ")}</p>}
        <button disabled={busy || !!problem} className="rounded-lg bg-[#E88732] px-4 py-2 font-bold text-[#25201A] disabled:opacity-50">{busy ? progress : "Надіслати лист через Leeloo"}</button>
      </fieldset>
    </form>}
    <div role="status" className="mt-2 space-y-1 break-words">
      {result?.error && <p className="text-red-800">{result.error}</p>}
      {result?.results.map(r => <p key={r.key} className={r.ok ? "text-emerald-800" : "text-red-800"}>{r.address} · {r.status}</p>)}
    </div>
  </details>;
}
