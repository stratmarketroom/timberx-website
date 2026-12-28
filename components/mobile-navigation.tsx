"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function MobileNavigation({ children }: { children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    function closeOnDesktop() {
      if (desktop.matches) panel.current?.hidePopover?.();
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <div className="lg:hidden">
      <button type="button" popoverTarget="mobile-navigation" aria-label="Меню"
        className="flex h-12 w-12 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[14px] border border-white/12 bg-white/6 text-white/90 hover:border-[#F2994A]/32 hover:bg-white/10">
        <span className="h-0.5 w-5 rounded-full bg-current" />
        <span className="h-0.5 w-5 rounded-full bg-current" />
        <span className="h-0.5 w-5 rounded-full bg-current" />
      </button>
      <div id="mobile-navigation" ref={panel} popover="auto"
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) {
            event.currentTarget.hidePopover();
          }
        }}
        className="fixed inset-auto top-[6.75rem] right-4 m-0 max-h-[calc(100dvh-8rem)] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-[20px] border border-white/12 bg-[#121315] p-4 text-white shadow-[0_30px_80px_rgba(0,0,0,0.42)] sm:top-[7.5rem] sm:max-h-[calc(100dvh-8.5rem)] md:right-6 lg:hidden">
        {children}
      </div>
    </div>
  );
}
