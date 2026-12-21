"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { DeliveryNotice } from "@/lib/integrations/sendgrid-events";

export function EmailFailures() {
  const [items, setItems] = useState<DeliveryNotice[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const response = await fetch("/api/admin/email-failures/", {cache:"no-store", signal:controller.signal});
        if (response.status === 401) setItems([]);
        if (!response.ok) return;
        const rows: DeliveryNotice[] = await response.json();
        if (!controller.signal.aborted) setItems(rows.filter(row => !localStorage.getItem("tx-mail-" + row.id)));
      } catch {
        // Retry on the next poll. A network error is not a delivery failure.
      } finally { pending = false; }
    }
    void refresh();
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  if (!items.length) return null;
  return <section role="alert" className="max-h-60 overflow-y-auto border-b border-red-200 bg-red-50 px-5 py-3 text-sm text-red-950">
    {items.map(item => <div key={item.id} className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 py-1">
      <strong>Лист не доставлено</strong>
      {item.publicId && <Link className="font-bold underline" href={"/admin/leads/" + encodeURIComponent(item.publicId) + "/#communication"}>{item.publicId}</Link>}
      <span className="break-all">{item.address}</span>
      <span>{item.subject}</span>
      <span>{new Date(item.time * 1000).toLocaleString("uk-UA", {dateStyle:"short",timeStyle:"short",timeZone:"Europe/Kyiv"})}</span>
      <button className="ml-auto rounded-lg border border-red-300 px-3 py-1 font-semibold" onClick={()=>{
        localStorage.setItem("tx-mail-" + item.id, "1");
        setItems(items.filter(row => row.id !== item.id));
      }}>Переглянуто</button>
    </div>)}
  </section>;
}
