export const socialProfiles = [
  {
    id: "facebook",
    label: "Facebook",
    href: "https://www.facebook.com/timberx.factory",
  },
  {
    id: "instagram",
    label: "Instagram",
    href: "https://www.instagram.com/timberx.factory/",
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    href: "https://www.linkedin.com/company/145563354/",
  },
] as const;

export type SocialProfileId = (typeof socialProfiles)[number]["id"];
