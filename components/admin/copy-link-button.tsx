"use client";

import { useState } from "react";

export function CopyLinkButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button
      type="button"
      onClick={copyLink}
      className="h-10 rounded-[8px] border border-[#F2994A]/40 bg-white px-4 text-sm font-bold text-[#A95815] transition hover:bg-[#FFF0DF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A95815]"
    >
      {copied ? "Скопійовано" : "Копіювати посилання"}
    </button>
  );
}
