import { normalizeProductDirection } from "@/lib/product-catalog";

export const leelooSalesPlans = {
  "Покрівельні ферми з МЗП": "6b152789adaddbe3019fc254",
  "Клеєний брус і конструкції": "6b1527a90edf7d191a091f65",
  Мономодулі: "6b1527ee3c0c1a6f60023a8d",
  "Модульні будинки": "6b1525ca0edf7d191a0841ff",
  "Каркасні будинки": "6b1527d40edf7d191a093860",
  Інше: "6b1527f8adaddbe3019ff261",
} as const;

export type LeelooDirection = keyof typeof leelooSalesPlans;

export const crmToLeelooStatusNames: Record<string, string> = {
  new: "Нова",
  in_progress: "В роботі",
  qualified: "Кваліфікована",
  proposal_sent: "КП відправлено",
  won: "Виграна",
  lost: "Втрачена",
  no_response: "Без відповіді",
  spam: "Втрачена",
};

const leelooToCrmStatuses = new Map(
  Object.entries({
    Нова: "new",
    "В роботі": "in_progress",
    Кваліфікована: "qualified",
    "КП відправлено": "proposal_sent",
    Виграна: "won",
    Втрачена: "lost",
    "Без відповіді": "no_response",
  }).map(([name, status]) => [normalizeLabel(name), status]),
);

const planDirections = new Map<string, LeelooDirection>(
  Object.entries(leelooSalesPlans).map(([direction, salesPlanId]) => [
    salesPlanId,
    direction as LeelooDirection,
  ]),
);

function normalizeLabel(value: string) {
  return value.trim().toLocaleLowerCase("uk-UA");
}

export function resolveLeelooSalesPlan(productInterest: string | null) {
  const direction = normalizeProductDirection(productInterest) ?? "Інше";
  return { name: direction, id: leelooSalesPlans[direction] };
}

export function resolveLeelooStatusName(crmStatus: string) {
  return crmToLeelooStatusNames[crmStatus] ?? null;
}

export function resolveCrmDirection(salesPlanId: string) {
  return planDirections.get(salesPlanId.trim()) ?? null;
}

export function resolveCrmStatus(leelooStatusName: string, currentCrmStatus?: string | null) {
  const status = leelooToCrmStatuses.get(normalizeLabel(leelooStatusName)) ?? null;

  // Leeloo has one failure stage for both CRM "lost" and "spam". Preserve the
  // more specific CRM value when it was already set intentionally.
  if (status === "lost" && currentCrmStatus === "spam") {
    return "spam";
  }

  return status;
}
