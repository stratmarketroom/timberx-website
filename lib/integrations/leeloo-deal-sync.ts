import "server-only";

import {
  createLeelooDeal,
  getLeelooPersonDeals,
  getLeelooSalesPlanStatuses,
  updateLeelooDeal,
} from "./leeloo";

const salesPlans = {
  "Модульні будинки": "6b1525ca0edf7d191a0841ff",
  "Ферми МЗП": "6b152789adaddbe3019fc254",
  "Клеєні конструкції": "6b1527a90edf7d191a091f65",
  "Каркасно-панельні будинки": "6b1527d40edf7d191a093860",
  "Санітарні модулі": "6b1527ee3c0c1a6f60023a8d",
  Фахверк: "6b1527f33c0c1a6f60023ecf",
  Інше: "6b1527f8adaddbe3019ff261",
} as const;

const statusNames: Record<string, string> = {
  new: "Нова",
  in_progress: "В роботі",
  qualified: "Кваліфікована",
  proposal_sent: "КП відправлено",
  won: "Виграна",
  lost: "Втрачена",
  no_response: "Без відповіді",
  spam: "Втрачена",
};

const productAliases: Array<[RegExp, keyof typeof salesPlans]> = [
  [/(модульн|мономодул)/iu, "Модульні будинки"],
  [/(ферм|мзп|металозуб)/iu, "Ферми МЗП"],
  [/(клеєн|клеен)/iu, "Клеєні конструкції"],
  [/(виробнич.*кооперац|кооперац.*виробнич)/iu, "Клеєні конструкції"],
  [/(каркасно.?панель|каркасно.?модуль)/iu, "Каркасно-панельні будинки"],
  [/(санітарн|санитарн)/iu, "Санітарні модулі"],
  [/(фахверк|fachwerk)/iu, "Фахверк"],
];

export type LeelooDealSyncInput = {
  publicId: string;
  personId: string;
  productInterest: string | null;
  status: string;
  proposalAmount: number | null;
  proposalCurrency: string | null;
  wonAmount: number | null;
  wonCurrency: string | null;
};

export type LeelooDealSyncResult = {
  action: "created" | "updated" | "unchanged" | "moved";
  dealId: string;
  salesPlanId: string;
  salesPlanName: string;
  statusId: string;
  statusName: string;
  value: number | null;
  currency: string | null;
  movedFrom?: {
    dealId: string;
    salesPlanId: string;
    salesPlanName: string | null;
  };
};

function resolveSalesPlan(productInterest: string | null) {
  const normalized = productInterest?.trim() ?? "";
  const exact = Object.keys(salesPlans).find(
    (name) => name.toLocaleLowerCase("uk-UA") === normalized.toLocaleLowerCase("uk-UA"),
  ) as keyof typeof salesPlans | undefined;

  if (exact) {
    return { name: exact, id: salesPlans[exact] };
  }

  const alias = productAliases.find(([pattern]) => pattern.test(normalized))?.[1] ?? "Інше";
  return { name: alias, id: salesPlans[alias] };
}

function resolveDealValue(input: LeelooDealSyncInput) {
  if (input.status === "won" && input.wonAmount !== null) {
    return { value: input.wonAmount, currency: input.wonCurrency ?? "UAH" };
  }

  return {
    value: input.proposalAmount,
    currency: input.proposalAmount === null ? null : input.proposalCurrency ?? "UAH",
  };
}

function findStatusByName(
  statuses: Awaited<ReturnType<typeof getLeelooSalesPlanStatuses>>,
  statusName: string,
) {
  const normalizedName = statusName.trim().toLocaleLowerCase("uk-UA");

  return statuses.find(
    (status) => status.status_name.trim().toLocaleLowerCase("uk-UA") === normalizedName,
  );
}

export async function syncLeelooDeal(input: LeelooDealSyncInput): Promise<LeelooDealSyncResult> {
  const plan = resolveSalesPlan(input.productInterest);
  const targetStatusName = statusNames[input.status];

  if (!targetStatusName) {
    throw new Error(`CRM status is not mapped to Leeloo: ${input.status}`);
  }

  const [statuses, deals] = await Promise.all([
    getLeelooSalesPlanStatuses(plan.id),
    getLeelooPersonDeals(input.personId),
  ]);
  const targetStatus = findStatusByName(statuses, targetStatusName);

  if (!targetStatus) {
    throw new Error(`Leeloo stage "${targetStatusName}" is missing in sales plan "${plan.name}"`);
  }

  const dealName = input.publicId.trim().toUpperCase();
  const matchingDeals = deals.filter(
    (deal) => deal.deal_name?.trim().toUpperCase() === dealName,
  );
  const dealsInTargetPlan = matchingDeals.filter(
    (deal) => deal.sales_plan_id === plan.id,
  );

  if (dealsInTargetPlan.length > 1) {
    throw new Error(`More than one Leeloo deal is linked to ${dealName} in ${plan.name}`);
  }

  // Leeloo keeps the original technical name on a deal even after its display
  // name is archived. Prefer the deal in the CRM-selected plan; otherwise use
  // the single non-zero (active) deal or the newest record as the move source.
  const activeDeals = matchingDeals.filter((deal) => Number(deal.value ?? 0) !== 0);
  const existing =
    dealsInTargetPlan[0] ??
    (activeDeals.length === 1 ? activeDeals[0] : undefined) ??
    [...matchingDeals].sort((a, b) =>
      (b.deal_created_at ?? "").localeCompare(a.deal_created_at ?? ""),
    )[0];

  const amount = resolveDealValue(input);

  if (existing && existing.sales_plan_id !== plan.id) {
    const previousStatuses = await getLeelooSalesPlanStatuses(existing.sales_plan_id);
    const lostStatus = findStatusByName(previousStatuses, "Втрачена");
    const previousStatus = previousStatuses.find(
      (status) => status.status_id === existing.status_id,
    );

    if (!lostStatus) {
      throw new Error(
        `Leeloo stage "Втрачена" is missing in previous sales plan ${existing.sales_plan_name ?? existing.sales_plan_id}`,
      );
    }

    const archivedDealName = `${dealName} · архів · ${existing.sales_plan_name ?? existing.sales_plan_id} · ${new Date().toISOString().slice(0, 19)}`;
    const isFinalDeal =
      previousStatus?.is_failure === true ||
      ["виграна", "втрачена"].includes(
        (previousStatus?.status_name ?? existing.status_name ?? "")
          .trim()
          .toLocaleLowerCase("uk-UA"),
      );

    await updateLeelooDeal({
      dealId: existing.deal_id,
      // Leeloo does not allow moving a deal out of a final stage. In that case
      // keep the final stage, but archive the old record and zero its value so
      // revenue is counted only in the newly selected product plan.
      statusId: isFinalDeal ? existing.status_id : lostStatus.status_id,
      dealName: archivedDealName,
      value: 0,
      currency: existing.currency ?? amount.currency ?? "UAH",
      ignoreActions: true,
    });

    const moved = await createLeelooDeal({
      salesPlanId: plan.id,
      personId: input.personId,
      statusId: targetStatus.status_id,
      dealName,
      value: amount.value,
      currency: amount.currency,
    });

    return {
      action: "moved",
      dealId: moved.deal_id,
      salesPlanId: plan.id,
      salesPlanName: plan.name,
      statusId: targetStatus.status_id,
      statusName: targetStatusName,
      value: moved.value ?? amount.value,
      currency: moved.currency ?? amount.currency,
      movedFrom: {
        dealId: existing.deal_id,
        salesPlanId: existing.sales_plan_id,
        salesPlanName: existing.sales_plan_name ?? null,
      },
    };
  }

  if (!existing) {
    const created = await createLeelooDeal({
      salesPlanId: plan.id,
      personId: input.personId,
      statusId: targetStatus.status_id,
      dealName,
      value: amount.value,
      currency: amount.currency,
    });

    return {
      action: "created",
      dealId: created.deal_id,
      salesPlanId: plan.id,
      salesPlanName: plan.name,
      statusId: targetStatus.status_id,
      statusName: targetStatusName,
      value: created.value ?? amount.value,
      currency: created.currency ?? amount.currency,
    };
  }

  const amountChanged =
    amount.value !== null &&
    (Number(existing.value ?? 0) !== amount.value || existing.currency !== amount.currency);
  const needsUpdate = existing.status_id !== targetStatus.status_id || amountChanged;

  let syncedDeal = existing;

  if (needsUpdate) {
    syncedDeal = await updateLeelooDeal({
      dealId: existing.deal_id,
      statusId: targetStatus.status_id,
      dealName,
      value: amount.value,
      currency: amount.currency,
      // CRM remains the source of truth. Leeloo automations are not fired until
      // a per-lead automation switch is added and explicitly enabled.
      ignoreActions: true,
    });
  }

  return {
    action: needsUpdate ? "updated" : "unchanged",
    dealId: existing.deal_id,
    salesPlanId: plan.id,
    salesPlanName: plan.name,
    statusId: targetStatus.status_id,
    statusName: targetStatusName,
    value: syncedDeal.value ?? amount.value,
    currency: syncedDeal.currency ?? amount.currency,
  };
}
