"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  getProductModelOptions,
  normalizeProductDirection,
  productDirectionOptions,
} from "@/lib/product-catalog";

const inputClass =
  "h-14 w-full rounded-[9px] border border-[#D8CFC2] bg-[#FBFAF7] px-4 text-lg font-semibold text-[#25201A] outline-none placeholder:text-[#9A9288] transition focus:border-[#F2994A]/70 focus-visible:ring-2 focus-visible:ring-[#F2994A]/25";

function FormField({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold uppercase tracking-[0.14em] text-[#8A8176]">{label}</span>
      <div className="mt-2">{children}</div>
      {note ? <span className="mt-1 block text-sm leading-6 text-[#8A8176]">{note}</span> : null}
    </label>
  );
}

function getInitialModel(projectType: string, direction: string) {
  const options = getProductModelOptions(direction);

  if (!projectType) {
    return { selected: "", other: "" };
  }

  if (options.includes(projectType)) {
    return { selected: projectType, other: "" };
  }

  return {
    selected: "Інше",
    other: projectType.startsWith("Інше:") ? projectType.slice("Інше:".length).trim() : projectType,
  };
}

export function LeadProductFields({
  productInterest,
  productInterestOther,
  projectType,
}: {
  productInterest: string | null;
  productInterestOther: string | null;
  projectType: string | null;
}) {
  const initialDirection = normalizeProductDirection(productInterest) ?? "";
  const initialModel = getInitialModel(projectType ?? "", initialDirection);
  const [direction, setDirection] = useState(initialDirection);
  const [directionOther, setDirectionOther] = useState(productInterestOther ?? "");
  const [model, setModel] = useState(initialModel.selected);
  const [modelOther, setModelOther] = useState(initialModel.other);
  const modelOptions = useMemo(() => getProductModelOptions(direction), [direction]);

  return (
    <>
      <FormField label="Напрям" note="Визначає план продажів у Leeloo та групу у звітах.">
        <select
          name="productInterest"
          required
          value={direction}
          onChange={(event) => {
            setDirection(event.target.value);
            setDirectionOther("");
            setModel("");
            setModelOther("");
          }}
          className={inputClass}
        >
          <option value="">Оберіть напрям</option>
          {productDirectionOptions.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      </FormField>

      {direction === "Інше" ? (
        <FormField label="Уточнення напряму" note="Обов’язково для значення «Інше».">
          <input
            name="productInterestOther"
            required
            value={directionOther}
            onChange={(event) => setDirectionOther(event.target.value)}
            className={inputClass}
          />
        </FormField>
      ) : null}

      <FormField label="Продукт / модель" note="Список залежить від вибраного напряму.">
        <select
          name="projectType"
          value={model}
          onChange={(event) => {
            setModel(event.target.value);
            setModelOther("");
          }}
          disabled={!direction}
          className={inputClass}
        >
          <option value="">{direction ? "Не визначено" : "Спочатку оберіть напрям"}</option>
          {modelOptions.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      </FormField>

      {model === "Інше" ? (
        <FormField label="Уточнення продукту / моделі" note="Обов’язково для значення «Інше».">
          <input
            name="projectTypeOther"
            required
            value={modelOther}
            onChange={(event) => setModelOther(event.target.value)}
            className={inputClass}
          />
        </FormField>
      ) : null}
    </>
  );
}
