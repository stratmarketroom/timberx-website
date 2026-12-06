"use client";

import type { AnchorHTMLAttributes, ReactNode } from "react";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { buildLeelooEntryUrl } from "@/lib/lead-system/attribution";

type AnalyticsLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  eventName: string;
  eventParams?: Record<string, string | number | boolean | null | undefined>;
  leelooSourceCta?: string;
  children: ReactNode;
};

export function AnalyticsLink({
  eventName,
  eventParams,
  leelooSourceCta,
  onClick,
  children,
  ...props
}: AnalyticsLinkProps) {
  return (
    <a
      {...props}
      onClick={(event) => {
        if (leelooSourceCta) {
          event.currentTarget.href = buildLeelooEntryUrl({ sourceCta: leelooSourceCta });
        }
        trackAnalyticsEvent(eventName, eventParams);
        onClick?.(event);
      }}
    >
      {children}
    </a>
  );
}
