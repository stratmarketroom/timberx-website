"use client";

import Image from "next/image";
import { useState } from "react";

const works = [
  ["bridge", "Дерев’яний міст", "Пішохідний міст із вигнутими дерев’яними поручнями"],
  ["bridge-frame", "Каркас мосту", "Дерев’яний каркас мосту з діагональними зв’язками"],
  ["arch", "Будівля з арковою покрівлею", "Аркова покрівля над заскленим фасадом"],
  ["dome", "Купольний каркас", "Радіально розташовані дерев’яні ребра купола"],
  ["dome-building", "Купольний будинок", "Купольний будинок із мансардними вікнами серед дерев"],
];

export function WorkGallery() {
  const [selected, setSelected] = useState(0);
  const [file, label, alt] = works[selected];
  const src = `/images/industrial-projects/${file}.webp`;

  return (
    <>
      <div className="mt-7 hidden grid-cols-4 grid-rows-2 gap-3 lg:grid xl:gap-4">
        {works.map(([name, title, description], index) => (
          <a key={name} href={`/images/industrial-projects/${name}.webp`} target="_blank" rel="noopener"
            aria-label={`Збільшити фото в новій вкладці — ${title}`}
            className={`group relative isolate cursor-zoom-in overflow-hidden rounded-xl bg-[#101112] focus-visible:outline-2 focus-visible:outline-[#F2994A] ${index === 0 ? "col-span-2 row-span-2" : "aspect-[1.55]"}`}>
            <Image src={`/images/industrial-projects/${name}.webp`} alt={description} fill
              sizes={index === 0 ? "46vw" : "23vw"}
              className="object-cover motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-105" />
            <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
            <span className={`absolute inset-x-0 bottom-0 font-semibold leading-tight text-white ${index === 0 ? "p-6 text-2xl" : "p-4 text-base xl:text-lg"}`}>{title}</span>
            <span aria-hidden="true" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-lg text-white group-hover:bg-[#aa5315]">↗</span>
          </a>
        ))}
      </div>
      <figure className="mt-5 grid items-center gap-4 lg:hidden">
        <div aria-live="polite">
          <a href={src} target="_blank" rel="noopener" aria-label={`Збільшити фото в новій вкладці — ${label}`}
            className="relative block aspect-[3/2] cursor-zoom-in overflow-hidden rounded-xl bg-[#101112]">
            <Image src={src} alt={alt} fill sizes="(min-width:1024px) 60vw, 100vw" className="object-contain" />
            <span aria-hidden="true" className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full bg-black/70 text-xl text-white">↗</span>
          </a>
          <p className="mt-3 flex items-baseline justify-between gap-3 text-lg font-bold text-white sm:text-2xl">
            {label}
            <span className="shrink-0 text-sm font-medium text-[#F2994A]">{selected + 1} / {works.length}</span>
          </p>
        </div>
        <figcaption className="grid grid-cols-5 gap-1.5">
          {works.map(([name, title], index) => (
            <button type="button" key={name} onClick={() => setSelected(index)} aria-label={title} aria-pressed={selected === index}
              className="flex min-h-11 cursor-pointer items-center gap-3 overflow-hidden rounded-lg border-2 border-white/15 text-left font-semibold text-white/85 hover:border-[#F2994A]/60 aria-pressed:border-[#F2994A] aria-pressed:text-[#F2994A]">
              <Image src={`/images/industrial-projects/${name}.webp`} alt="" width={192} height={128}
                className="h-12 w-full object-cover" />
            </button>
          ))}
        </figcaption>
      </figure>
    </>
  );
}
