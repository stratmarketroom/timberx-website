"use client";

import Image from "next/image";
import { useRef, useState } from "react";

const photos = [
  ["production/hundegger-workshop.jpg", "Лінія обробки деревини Hundegger"],
  ["production/weinmann.jpg", "Виробнича лінія WEINMANN"],
  ["production/panel-window.jpg", "Віконний проріз у стіновій панелі"],
  ["production/truss.jpg", "Ферми на металозубчастих пластинах"],
  ["fermy-mzp/production-truss-stack-1.png", "Партія покрівельних ферм"],
  ["fermy-mzp/shipment-truss-loader-1.jpg", "Відвантаження готових ферм"],
];

export function Gallery() {
  const [index, setIndex] = useState(0);
  const start = useRef<number | null>(null);
  const [path, caption] = photos[index];
  function move(delta: number) {
    setIndex(i => (i + delta + photos.length) % photos.length);
  }
  return (
    <figure aria-label="Фото виробництва" className="min-w-0"
      onKeyDown={event => {
        if (event.key === "ArrowRight") move(1);
        if (event.key === "ArrowLeft") move(-1);
      }}>
      <div className="group relative aspect-[5/4] touch-pan-y overflow-hidden rounded-2xl bg-black/30 lg:aspect-auto lg:h-[490px]"
        onTouchStart={e => { start.current = e.touches[0].clientX; }}
        onTouchEnd={e => {
          if (start.current === null) return;
          const dx = e.changedTouches[0].clientX - start.current;
          if (Math.abs(dx) > 55) move(dx < 0 ? 1 : -1);
          start.current = null;
        }}>
        <Image src={'/images/' + path} alt={caption} fill sizes="(min-width: 1024px) 48vw, 100vw"
          className="object-cover motion-safe:transition-transform motion-safe:duration-500 group-hover:scale-[1.035]" />
      </div>
      <figcaption className="mt-4 flex items-center justify-between gap-3">
        <div aria-live="polite" aria-atomic="true" className="text-sm text-white/85">
          <span className="mr-3 inline-block font-semibold tabular-nums text-[#F2994A]">0{index + 1} / 0{photos.length}</span>
          {caption}
        </div>
        <div className="flex gap-2">
          {[-1, 1].map(delta => (
            <button type="button" key={delta} aria-label={delta === 1 ? "Наступне фото" : "Попереднє фото"}
              onClick={() => move(delta)} className="grid size-11 cursor-pointer place-items-center rounded-full border border-white/25 text-xl transition hover:border-[#F2994A] hover:text-[#F2994A]">
              {delta === 1 ? "→" : "←"}
            </button>
          ))}
        </div>
      </figcaption>
    </figure>
  );
}
