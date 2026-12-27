"use client";

import { useEffect, useRef, useState } from "react";
import { trackAnalyticsEvent } from "@/lib/analytics";
import {
  buildLeelooEntryUrl, frameDirection, frameHomesLeelooSiteEntryUrl, getLeadAttribution,
  type frameDirectCtas,
} from "@/lib/lead-system/attribution";

export function ProjectContact({ sourceCta, className, children }: {
  sourceCta: typeof frameDirectCtas[number];
  className: string;
  children: string;
}) {
  const request = useRef<string | null>(null);
  const busy = useRef(false);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  useEffect(() => {
    function restore() {
      busy.current = false;
      request.current = null;
      setStatus("idle");
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  async function openForm() {
    if (busy.current) return;
    busy.current = true;
    setStatus("loading");
    try {
      request.current ??= JSON.stringify({
        ...getLeadAttribution(), retryId: crypto.randomUUID(), kind: "frame_direct",
        sourceCta, sourcePage: window.location.pathname, productInterest: frameDirection,
      });
      const response = await fetch("/api/leads/prepare/", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: request.current, signal: AbortSignal.timeout(15000),
      });
      if (response.status === 409) request.current = null;
      if (!response.ok) throw new Error("Preparation failed");
      const result = await response.json();
      if (!result.ok || !result.ticket) throw new Error("Missing ticket");
      const url = buildLeelooEntryUrl({
        sourceCta, productInterest: frameDirection, frameTicket: result.ticket,
        entryUrl: frameHomesLeelooSiteEntryUrl,
      });
      window.location.assign(url);
    } catch {
      busy.current = false;
      setStatus("error");
      return;
    }
    trackAnalyticsEvent("frame_contact_click", { source_cta: sourceCta });
  }

  return (
    <>
      <button type="button" className={className + " cursor-pointer text-left"}
        disabled={status === "loading"} onClick={openForm} data-frame-contact={sourceCta}>
        {status === "loading" ? "Відкриваємо форму…" : children}
      </button>
      {status === "error" && (
        <span role="alert" className="block mt-2 text-sm text-orange-200">
          Не вдалося відкрити форму. Спробуйте ще раз або напишіть на{" "}
          <a className="underline" href="mailto:sales@timberx.com.ua">sales@timberx.com.ua</a>.
        </span>
      )}
    </>
  );
}
