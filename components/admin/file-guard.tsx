"use client";

import {useState} from "react";
import {deleteFileAction} from "@/app/admin/leads/[publicId]/actions";

export function FileGuard({publicId,id,name,protection}:{
  publicId:string;id:string;name:string;protection?:{links:number;bundles:number}
}) {
  const [confirm,setConfirm]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  if(protection) return <div className="max-w-sm text-sm text-amber-900">
    <strong>Видалення заблоковано.</strong> Активних комплектів — {protection.bundles}, окремих посилань — {protection.links}.
    {protection.bundles>0 && <a className="ml-1 underline" href="#bundle-history" onClick={()=>{
      const history=document.querySelector<HTMLDetailsElement>("#bundle-history");
      if(history) history.open=true;
    }}>Переглянути комплекти</a>}
    <p>Спочатку відкличте доступ або дочекайтеся завершення строку.</p>
  </div>;
  if(!confirm) return <button type="button" className="rounded-lg border border-red-200 px-3 py-2 text-red-700" onClick={()=>setConfirm(true)}>Видалити</button>;
  return <form className="max-w-sm space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm" onSubmit={async e=>{
    e.preventDefault();
    if(busy) return;
    setBusy(true);
    try {
      const result=await deleteFileAction(new FormData(e.currentTarget,(e.nativeEvent as SubmitEvent).submitter));
      if(!result.deleted) setError("Файл захищений чинним посиланням. Видалення заблоковано.");
    } catch {setError("Не вдалося підтвердити видалення. Оновіть картку.");}
    finally {setBusy(false);}
  }}>
    <input type="hidden" name="publicId" value={publicId}/>
    <input type="hidden" name="fileId" value={id}/>
    <p className="break-all">Видалити «{name}» зі сховища без можливості відновлення?</p>
    {error && <p role="alert">{error}</p>}
    <button type="button" disabled={busy} onClick={()=>setConfirm(false)} className="rounded-lg border bg-white p-2">Скасувати</button>
    <button disabled={busy||!!error} name="confirmation" value="delete" className="ml-2 rounded-lg bg-red-800 p-2 text-white disabled:opacity-50">Так, видалити</button>
  </form>;
}
