"use client";

import { ProjectContact } from "./project-contact";
import { isTrussPage, isGeneralHeaderPage, isFramePage, isGlulamPage, isModularPage } from "@/lib/lead-system/attribution";
import { usePathname } from "next/navigation";
import { trackAnalyticsEvent } from "@/lib/analytics";
import {
  buildLeelooEntryUrl,
  getLeadAttribution,
  leelooSiteEntryUrl,
  resolveLeelooSiteEntryUrl,
} from "@/lib/lead-system/attribution";

type MessengerChannel = "telegram" | "viber";

type MessengerLink = {
  channel: MessengerChannel;
  label: string;
  href: string;
};

type MessengerQuickLinksProps = {
  sourceCtaPrefix?: string;
  layout?: "compact" | "mobile";
  className?: string;
  telegramEntryUrl?: string;
};

const messengerLinks: MessengerLink[] = [
  {
    channel: "telegram",
    label: "Telegram",
    href: leelooSiteEntryUrl,
  },
  {
    channel: "viber",
    label: "Viber",
    href: "viber://chat?number=%2B380674121310",
  },
];

function TelegramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M21.4 4.4a1 1 0 0 0-1-.1L3.3 11.2a1 1 0 0 0 .1 1.9l4.3 1.4 1.6 4.8a1 1 0 0 0 1.8.3l2.4-3.1 4.2 3.1a1 1 0 0 0 1.6-.6l2.4-13.6a1 1 0 0 0-.3-1zM9.6 14.1l7.8-6.1-6.5 7.4-.3 1.9-1-3.2z" />
    </svg>
  );
}

function EmailIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <path d="m3.5 6.5 7.3 5.6a2 2 0 0 0 2.4 0l7.3-5.6" />
    </svg>
  );
}

function ViberIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.5 2 4 4.1 4 8.8v4.5c0 2.2 1.3 3.8 3.6 4.3v2.6a1 1 0 0 0 1.6.8l3.2-2.4H12c5.5 0 8-2.1 8-6.8V8.8C20 4.1 17.5 2 12 2zm4.4 9.7a.8.8 0 0 1-1.1.3l-1.1-.6c-.4-.2-.9-.2-1.2.2l-.5.5c-.4.4-1.1.5-1.6.2-1-.6-2-1.6-2.6-2.7-.3-.5-.2-1.2.2-1.6l.5-.5c.3-.3.4-.8.2-1.2l-.6-1.1a.8.8 0 0 1 .3-1.1l.5-.3c.4-.2.8-.2 1.1.1l.7.7c.3.3.4.8.3 1.2l-.1.5c0 .2 0 .3.1.5.4.7 1 1.3 1.7 1.7.1.1.3.1.5.1l.5-.1c.4-.1.9 0 1.2.3l.7.7c.3.3.4.7.1 1.1l-.3.5z" />
    </svg>
  );
}

function trackMessengerClick(link: MessengerLink, sourceCtaPrefix: string) {
  const attribution = getLeadAttribution();
  trackAnalyticsEvent(`${link.channel}_click`, {
    source_cta: `${sourceCtaPrefix}_${link.channel}`,
    placement: sourceCtaPrefix,
  });

  const payload = {
    eventType: "messenger_click",
    channel: link.channel,
    sourcePage: window.location.pathname,
    sourceCta: `${sourceCtaPrefix}_${link.channel}`,
    ...attribution,
    metadata: {
      label: link.label,
      placement: sourceCtaPrefix,
    },
  };

  const body = JSON.stringify(payload);

  if (navigator.sendBeacon) {
    navigator.sendBeacon(
      "/api/lead-events",
      new Blob([body], { type: "application/json" }),
    );
    return;
  }

  fetch("/api/lead-events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {
    // Messenger navigation must remain available even if tracking fails.
  });
}

export function MessengerQuickLinks({
  sourceCtaPrefix = "header",
  layout = "compact",
  className = "",
  telegramEntryUrl,
}: MessengerQuickLinksProps) {
  const pathname = usePathname();
  const modular = isModularPage(pathname);
  const truss = isTrussPage(pathname);
  const frame = isFramePage(pathname);
  const general = isGeneralHeaderPage(pathname);
  const isMobile = layout === "mobile";
  const combined = !telegramEntryUrl && (truss || general || frame || modular || isGlulamPage(pathname));
  const style = isMobile
              ? "inline-flex h-16 flex-col items-center justify-center gap-1 rounded-[12px] border border-[#F2994A]/34 bg-[rgba(242,153,74,0.12)] px-1 text-xs font-semibold text-[#f4dfcf] transition hover:border-[#F2994A]/58 hover:bg-[#F2994A] hover:text-[#1B1D1F]"
              : "inline-flex h-12 w-12 items-center justify-center rounded-[14px] border border-[#F2994A]/34 bg-[rgba(242,153,74,0.12)] text-[#f4dfcf] shadow-[0_16px_32px_rgba(0,0,0,0.18)] transition hover:-translate-y-0.5 hover:border-[#F2994A]/58 hover:bg-[#F2994A] hover:text-[#1B1D1F]";
  const resolvedTelegramEntryUrl = telegramEntryUrl ?? resolveLeelooSiteEntryUrl(pathname);

  return (
    <div
      className={`items-center ${isMobile ? (combined ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-3") : "shrink-0 gap-2"} ${className}`}
      aria-label="Швидкий зв’язок"
    >
      {messengerLinks.map((link) => link.channel === "telegram" && combined ? (
        <ProjectContact key={link.channel} className={style} label="Telegram — обрати канал зв’язку"
          alternateButton={{
            label: "Email — обрати канал зв’язку",
            children: <><EmailIcon />{isMobile && <span>Email</span>}</>,
          }}
          sourceCta={truss ? (isMobile ? "truss_mobile" : "truss_header")
            : general ? (isMobile ? "general_mobile" : "general_header")
            : frame ? (isMobile ? "frame_mobile" : "frame_header")
            : modular ? (isMobile ? "modular_mobile" : "modular_header") : isMobile ? "glulam_mobile" : "glulam_header"}>
          <TelegramIcon />{isMobile ? <span>Telegram</span> : null}
        </ProjectContact>
      ) : (
        <a
          key={link.channel}
          href={link.channel === "telegram" ? resolvedTelegramEntryUrl : link.href}
          target={link.channel === "telegram" ? "_blank" : undefined}
          rel={link.channel === "telegram" ? "noreferrer" : undefined}
          aria-label={`Написати в ${link.label}`}
          title={link.label}
          onClick={(event) => {
            if (link.channel === "telegram") {
              event.currentTarget.href = buildLeelooEntryUrl({
                sourceCta: `${sourceCtaPrefix}_${link.channel}`,
                entryUrl: telegramEntryUrl,
              });
            }
            trackMessengerClick(link, sourceCtaPrefix);
          }}
          className={style}
        >
          {link.channel === "telegram" ? <TelegramIcon /> : <ViberIcon />}
          {isMobile ? <span>{link.label}</span> : null}
        </a>
      ))}
    </div>
  );
}
