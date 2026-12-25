"use client";

import type { AnchorHTMLAttributes, ReactNode } from "react";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { usePathname } from "next/navigation";
import { buildLeelooEntryUrl, forms, pageDirection } from "@/lib/lead-system/attribution";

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
  const pathname = usePathname();
  const isEmail = eventName === "email_click" && props.href?.startsWith("https://go.timberx.com.ua/");
  const href = isEmail ? forms[pageDirection(pathname)].email : props.href;
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        if (leelooSourceCta || isEmail) {
          event.currentTarget.href = buildLeelooEntryUrl({
            sourceCta: leelooSourceCta ?? String(eventParams?.placement ?? "site") + "_email",
            entryUrl: href,
          });
        }
        trackAnalyticsEvent(eventName, eventParams);
        onClick?.(event);
      }}
    >
      {children}
    </a>
  );
}

export function ProjectContactLink({
  placement,
  className,
  children,
}: {
  placement: string;
  className: string;
  children: ReactNode;
}) {
  const direction = pageDirection(usePathname());
  return (
    <AnalyticsLink
      href={forms[direction].url}
      leelooSourceCta={placement}
      eventName="project_contact_click"
      eventParams={{ placement, source_cta: placement, product_interest: direction }}
      className={className}
      target="_blank"
      rel="noreferrer"
    >
      {children}
    </AnalyticsLink>
  );
}
