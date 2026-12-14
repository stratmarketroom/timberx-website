"use client";

import Image from "next/image";
import { useState } from "react";
import { ZoomableImage } from "@/components/zoomable-image";

export function WorkshopGallery({ photos }: { photos: string[][] }) {
  const [active, setActive] = useState(0);
  const [caption, src] = photos[active];

  return (
    <figure className="min-w-0">
      <ZoomableImage
        key={src}
        src={src}
        alt={caption}
        fill
        sizes="(min-width: 1280px) 480px, (min-width: 768px) 44vw, 95vw"
        className="relative block aspect-[4/3] w-full cursor-zoom-in overflow-hidden rounded-2xl bg-[#302e2a] md:aspect-square"
        imageClassName="object-cover"
      />
      <figcaption aria-live="polite" className="flex items-baseline gap-3 py-3 text-sm leading-5">
        <span className="shrink-0 font-semibold tabular-nums text-[#93450b]">{active + 1} / {photos.length}</span>
        {caption}
      </figcaption>
      <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
        {photos.map(([label, image], index) => (
          <button key={image} type="button" aria-label={label} aria-pressed={active === index}
            onClick={() => setActive(index)}
            className="relative aspect-square min-h-11 cursor-pointer overflow-hidden rounded-lg opacity-75 transition hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-4 aria-pressed:opacity-100 aria-pressed:ring-2 aria-pressed:ring-[#b8550c] aria-pressed:ring-offset-2 aria-pressed:ring-offset-[#eee9e1]">
            <Image src={image} alt="" fill sizes="80px" className="object-cover" />
          </button>
        ))}
      </div>
    </figure>
  );
}
