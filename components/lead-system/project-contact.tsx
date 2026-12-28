"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { trackAnalyticsEvent } from "@/lib/analytics";
import {
  buildLeelooEntryUrl, frameDirection, frameHomesLeelooSiteEntryUrl, getLeadAttribution,
  generalDirection, generalEmailCtas, type generalDirectCtas, leelooSiteEntryUrl, emailProjectLeelooEntryUrl,
  trussDirection, trussEntryUrl, type trussDirectCtas,
  modularDirection, modularEntryUrl, type modularDirectCtas,
  type frameDirectCtas, type glulamDirectCtas, glulamDirection, glulamEntryUrl,
} from "@/lib/lead-system/attribution";

export function ProjectContact({ sourceCta, className, children, label, alternateButton }: {
  sourceCta: typeof trussDirectCtas[number] | typeof generalEmailCtas[number] | typeof generalDirectCtas[number] | typeof modularDirectCtas[number] | typeof frameDirectCtas[number] | typeof glulamDirectCtas[number];
  label?: string;
  alternateButton?: { label: string; children: ReactNode };
  className: string;
  children: ReactNode;
}) {
  const glulam = sourceCta.startsWith("glulam_");
  const modular = sourceCta.startsWith("modular_");
  const frame = sourceCta.startsWith("frame_");
  const truss = sourceCta.startsWith("truss_");
  const general = !truss && !frame && !modular && !glulam;
  const email = generalEmailCtas.some(cta => cta === sourceCta);
  const productInterest = truss ? trussDirection : general ? generalDirection : modular ? modularDirection : glulam ? glulamDirection : frameDirection;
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
        ...getLeadAttribution(), retryId: crypto.randomUUID(), kind: truss ? "truss_direct" : general ? "general_direct" : modular ? "modular_direct" : glulam ? "glulam_direct" : "frame_direct",
        sourceCta, sourcePage: window.location.pathname, productInterest,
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
        sourceCta, productInterest,
        ...(truss ? { trussTicket: result.ticket, entryUrl: trussEntryUrl }
          : general ? { generalTicket: result.ticket, entryUrl: email ? emailProjectLeelooEntryUrl : leelooSiteEntryUrl }
          : modular ? { modularTicket: result.ticket, entryUrl: modularEntryUrl } : glulam ? { glulamTicket: result.ticket, entryUrl: glulamEntryUrl }
          : { frameTicket: result.ticket, entryUrl: frameHomesLeelooSiteEntryUrl }),
      });
      window.location.assign(url);
    } catch {
      busy.current = false;
      setStatus("error");
      return;
    }
    if (general) {
      const placement = sourceCta === "home_email" ? "home_footer" : sourceCta === "footer_email" ? "footer"
        : sourceCta === "contacts_email_button" ? "contacts_cta" : sourceCta.startsWith("contacts_") ? "contacts_direct"
        : (sourceCta.startsWith("community_") || sourceCta.startsWith("crew_") || sourceCta.startsWith("builders_") || sourceCta.startsWith("factory_")) ? sourceCta : sourceCta.startsWith("production_") ? "production" : "header";
      trackAnalyticsEvent(email ? "email_click" : "general_contact_click", { source_cta: sourceCta, placement });
      return;
    }
    trackAnalyticsEvent(truss ? "truss_contact_click" : modular ? "modular_contact_click" : glulam ? "glulam_contact_click" : "frame_contact_click", { source_cta: sourceCta });
  }

  // Both header icons share the same in-flight request and retry ID.
  function renderButton(content: ReactNode, buttonLabel?: string) {
    return (
      <button type="button" className={className + " cursor-pointer text-left"}
        disabled={status === "loading"} onClick={openForm} aria-label={buttonLabel} title={buttonLabel}
        data-truss-contact={truss ? sourceCta : undefined}
        data-modular-contact={modular ? sourceCta : undefined}
        data-general-contact={general ? sourceCta : undefined}
        data-frame-contact={frame ? sourceCta : undefined} data-glulam-contact={glulam ? sourceCta : undefined}>
        {status === "loading" ? (buttonLabel ? "…" : "Відкриваємо форму…") : content}
      </button>
    );
  }

  return (
    <>
      {renderButton(children, label)}
      {alternateButton && renderButton(alternateButton.children, alternateButton.label)}
      {status === "error" && (
        <span role="alert" className="block mt-2 text-sm text-orange-200">
          Не вдалося відкрити форму. Спробуйте ще раз або напишіть на{" "}
          <a className="underline" href="mailto:office@timberx.com.ua">office@timberx.com.ua</a>.
        </span>
      )}
    </>
  );
}
