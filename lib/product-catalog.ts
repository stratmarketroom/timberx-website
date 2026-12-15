export const productDirectionOptions = [
  "Покрівельні ферми з МЗП",
  "Клеєний брус і конструкції",
  "Мономодулі",
  "Модульні будинки",
  "Каркасні будинки",
  "Інше",
] as const;

export type ProductDirection = (typeof productDirectionOptions)[number];

export const productModelsByDirection: Record<ProductDirection, readonly string[]> = {
  "Покрівельні ферми з МЗП": [],
  "Клеєний брус і конструкції": [],
  "Мономодулі": ["Офіс", "База", "Сауна", "Сан. модуль", "Готель"],
  "Модульні будинки": [
    "Skaut 25",
    "Skaut 35",
    "Skaut 50",
    "Scandi 80",
    "Мініготель",
    "Блок охорони",
  ],
  "Каркасні будинки": [
    "Каркасний будинок 93 м²",
    "Каркасно-панельний будинок Сімейний 77 м²",
  ],
  "Інше": [],
};

const productDirectionAliases: Record<ProductDirection, readonly string[]> = {
  "Покрівельні ферми з МЗП": ["Ферми МЗП"],
  "Клеєний брус і конструкції": ["Клеєні конструкції"],
  "Мономодулі": [],
  "Модульні будинки": [],
  "Каркасні будинки": [],
  "Інше": [],
};

export const productModelOptions = Array.from(
  new Set([...Object.values(productModelsByDirection).flat(), "Інше"]),
);

export function getProductModelOptions(direction: unknown) {
  const normalizedDirection = normalizeProductDirection(direction);
  const models = normalizedDirection ? productModelsByDirection[normalizedDirection] : [];

  return [...models, "Інше"];
}

export function getProductDirectionFilterValues(direction: unknown) {
  const normalizedDirection = normalizeProductDirection(direction);

  return normalizedDirection
    ? [normalizedDirection, ...productDirectionAliases[normalizedDirection]]
    : [];
}

function cleanValue(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeProductDirection(value: unknown): ProductDirection | null {
  const clean = cleanValue(value);
  if (!clean) return null;

  const exact = productDirectionOptions.find(
    (option) => option.toLocaleLowerCase("uk-UA") === clean.toLocaleLowerCase("uk-UA"),
  );
  if (exact) return exact;

  const normalized = clean.toLocaleLowerCase("uk-UA");

  if (/(ферм|мзп|металозуб)/u.test(normalized)) {
    return "Покрівельні ферми з МЗП";
  }

  if (/(клеєн|клеен|виробнич.*кооперац|кооперац.*виробнич|фахвер|fachwerk)/u.test(normalized)) {
    return "Клеєний брус і конструкції";
  }

  if (/(каркасн|домокомплект)/u.test(normalized)) {
    return "Каркасні будинки";
  }

  if (normalized === "мономодулі та модульні рішення") {
    return "Модульні будинки";
  }

  if (/(мономод|санітар|санитар)/u.test(normalized)) {
    return "Мономодулі";
  }

  if (/(модульн|skaut|скаут|scandi|мініготел|миниотел|блок охорони)/u.test(normalized)) {
    return "Модульні будинки";
  }

  return null;
}

export function canonicalizeProductDirection(value: unknown) {
  const clean = cleanValue(value);
  return normalizeProductDirection(clean) ?? (clean || null);
}

export function getProductDirectionLabel(value: unknown, fallback = "Напрям не вказано") {
  return normalizeProductDirection(value) ?? (cleanValue(value) || fallback);
}
