"use client";

import Image from "next/image";
import { useState } from "react";

const allProjects = [
  {
    label: "Покрівля ЖК",
    title: "Покрівельні ферми для житлового комплексу",
    text: "Для будинків з однаковими дахами TimberX виготовив серію ферм на металозубчастих пластинах. Бригада отримала готові конструкції для монтажу на об’єкті.",
    facts: [["11,5 м", "Проліт"], ["800 мм", "Крок ферм"], ["207 кг", "Маса ферми"]],
    photos: [["fermy-mzp/case-zhk-serial.jpg", "Дерев’яні ферми покрівлі житлового комплексу"]],
  },
  {
    label: "Великі прольоти",
    title: "Дерев’яна ферма для комерційної будівлі",
    text: "Щоб залишити приміщення вільним від проміжних колон, інженери TimberX спроєктували ферму з деревини класу C22 на металозубчастих пластинах M14.",
    facts: [["22 м", "Довжина ферми"], ["469 кг", "Маса ферми"]],
    photos: [["fermy-mzp/case-commercial-shipment.png", "Креслення ферми загальною довжиною 22 м"]],
  },
  {
    label: "Офіс продажу",
    title: "Офіс продажу ЖК LaLaLend",
    text: "Двоповерхова будівля з дерев’яним каркасом і панорамним склінням фасаду для відділу продажу житлового комплексу.",
    facts: [],
    photos: [
      ["projects/frame-buildings/frame.jpg", "Дерев’яний каркас"],
      ["projects/frame-buildings/facade.jpg", "Монтаж стінових панелей"],
      ["projects/frame-buildings/glazing.jpg", "Скління фасаду"],
    ],
  },
  {
    label: "Сосновель",
    title: "Модульні будинки для комплексу «Сосновель»",
    text: "Для заміського комплексу на Київщині TimberX спроєктував і виготовив на заводі серію будинків на дерев’яному каркасі для здачі в оренду.",
    facts: [["4 місяці", "Від фундаменту до здачі комплексу"]],
    photos: [["cases/sosnovel-case.jpg", "Будинки заміського комплексу «Сосновель» на Київщині"]],
  },
];

export function BuilderProjects({ trussesOnly = false }: { trussesOnly?: boolean }) {
  const projects = trussesOnly ? allProjects.slice(0, 2) : allProjects;
  const [selected, setSelected] = useState(0);
  const [photo, setPhoto] = useState(0);
  const project = projects[selected];
  const [file, alt] = project.photos[photo];
  const drawing = file.endsWith(".png");

  return (
    <>
      <div role="group" aria-label="Оберіть проєкт" className={`my-5 grid grid-cols-2 gap-2 sm:my-8 ${trussesOnly ? "" : "sm:grid-cols-4"}`}>
        {projects.map(({ label }, index) => (
          <button
            key={label}
            type="button"
            aria-pressed={selected === index}
            onClick={() => { setSelected(index); setPhoto(0); }}
            className="min-h-12 cursor-pointer rounded-xl border border-white/25 px-1 py-2 text-sm font-semibold text-white hover:border-[#F2994A] aria-pressed:border-[#F2994A] aria-pressed:bg-[#F2994A] aria-pressed:text-[#1B1D1F] lg:text-base"
          >
            {label}
          </button>
        ))}
      </div>
      <article aria-live="polite" className="grid items-center gap-5 lg:grid-cols-[1.15fr_1fr] lg:gap-10">
        <figure>
          <a href={`/images/${file}`} target="_blank" rel="noopener" aria-label={`Відкрити в новій вкладці — ${alt}`} className="relative block aspect-[4/3] cursor-zoom-in overflow-hidden rounded-xl bg-white sm:aspect-[16/10]">
            <Image src={`/images/${file}`} alt={alt} fill sizes="(min-width: 1024px) 50vw, 100vw" className={drawing ? "object-contain" : "object-cover"} />
          </a>
          {project.photos.length > 1 && (
            <figcaption className="mt-3 grid grid-cols-3 gap-2">
              {project.photos.map(([src, caption], index) => (
                <button key={src} type="button" aria-pressed={photo === index} onClick={() => setPhoto(index)} className="flex cursor-pointer flex-col gap-2 text-left text-xs leading-4 text-white/80 aria-pressed:text-[#F2994A] sm:text-sm">
                  <Image src={`/images/${src}`} alt="" width={180} height={90} className="aspect-[2/1] w-full rounded-lg border-2 border-current object-cover" />
                  {caption}
                </button>
              ))}
            </figcaption>
          )}
        </figure>
        <div>
          <h3 className="font-['Montserrat',_Arial,_sans-serif] text-xl font-bold leading-tight text-white sm:text-3xl">{project.title}</h3>
          {project.facts.length > 0 && (
            <dl className="mt-5 flex justify-between gap-2 border-y border-white/15 py-4">
              {project.facts.map(([value, name]) => (
                <div key={name} className="flex flex-col-reverse justify-end gap-1">
                  <dt className="text-xs text-white/80 sm:text-sm">{name}</dt>
                  <dd className="text-base font-bold text-[#F2994A] sm:text-2xl">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-4 leading-7 text-white/85 sm:text-lg">{project.text}</p>
        </div>
      </article>
    </>
  );
}
