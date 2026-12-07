import { AnalyticsLink } from "./analytics-link";
import { socialProfiles, type SocialProfileId } from "@/lib/social-profiles";

function SocialIcon({ platform }: { platform: SocialProfileId }) {
  if (platform === "facebook") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
        <path d="M13.5 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V10H7.3v3h2.8v8h3.4Z" />
      </svg>
    );
  }

  if (platform === "instagram") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
        <rect x="3.5" y="3.5" width="17" height="17" rx="5" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="17.4" cy="6.7" r="1.1" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M6.3 8.3H3.2V21h3.1V8.3ZM4.8 3A1.8 1.8 0 1 0 4.8 6.6 1.8 1.8 0 0 0 4.8 3ZM21 13.7c0-3.8-2-5.6-4.7-5.6-2.2 0-3.1 1.2-3.7 2V8.3H9.5V21h3.1v-6.3c0-1.7.3-3.3 2.4-3.3 2 0 2.1 1.9 2.1 3.4V21H21v-7.3Z" />
    </svg>
  );
}

export function SocialLinks({
  placement,
  className = "",
}: {
  placement: "footer" | "contacts_direct";
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-2 ${className}`} aria-label="TimberX у соціальних мережах">
      {socialProfiles.map((profile) => (
        <AnalyticsLink
          key={profile.id}
          href={profile.href}
          eventName="social_click"
          eventParams={{ placement, platform: profile.id }}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`TimberX у ${profile.label}`}
          title={profile.label}
          className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#F2994A]/34 bg-[rgba(242,153,74,0.12)] text-[#f4dfcf] transition duration-200 hover:-translate-y-0.5 hover:border-[#F2994A]/58 hover:bg-[#F2994A] hover:text-[#1B1D1F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2994A]"
        >
          <SocialIcon platform={profile.id} />
        </AnalyticsLink>
      ))}
    </div>
  );
}
