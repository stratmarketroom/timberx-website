import "server-only";

import { createHash } from "node:crypto";

import { absoluteUrl } from "@/lib/seo-config";
import {
  insertSupabaseRow,
  selectSupabaseRows,
  updateSupabaseRows,
  upsertSupabaseRows,
} from "@/lib/lead-system/supabase-rest";
import {
  addLeelooPersonComment,
  getLeelooPersonDeals,
  getLeelooSalesPlanStatuses,
  isLeelooConfigured,
  type LeelooDeal,
} from "./leeloo";
import { resolveCrmDirection, resolveCrmStatus } from "./leeloo-deal-mapping";
import type { LeelooDealSyncResult } from "./leeloo-deal-sync";

type Row = Record<string, unknown>;

type ReconciliationLead = {
  id: string;
  publicId: string;
  clientId: string;
  status: string;
  productInterest: string | null;
  productInterestOther: string | null;
  projectTitle: string | null;
  proposalAmount: number | null;
  proposalCurrency: string | null;
  wonAmount: number | null;
  wonCurrency: string | null;
  updatedAt: string;
};

type ClientClassification = {
  clientType: string;
  clientTypeOther: string | null;
  relationshipStatus: string;
  relationshipStatusOther: string | null;
};

type DealLink = {
  leadId: string;
  dealId: string;
  crmStateHash: string | null;
};

export type LeelooReconciliationResult = {
  apply: boolean;
  clients: number;
  leads: number;
  matchedDeals: number;
  updatedLeads: number;
  unchangedLeads: number;
  contextsPushed: number;
  contextsUnchanged: number;
  conflicts: Array<{ publicId: string; reason: string }>;
  changes: Array<{ publicId: string; fields: string[]; dealId: string }>;
  errors: Array<{ clientId: string; personId: string; error: string }>;
};

const openStatuses = new Set(["new", "in_progress", "qualified", "proposal_sent", "no_response"]);

const statusLabels: Record<string, string> = {
  new: "Нова",
  in_progress: "В роботі",
  qualified: "Кваліфікована",
  proposal_sent: "КП відправлено",
  won: "Виграна",
  lost: "Втрачена",
  no_response: "Без відповіді",
  spam: "Спам",
};

const clientTypeLabels: Record<string, string> = {
  developer: "Девелопер",
  builder: "Забудовник",
  general_contractor: "Генпідрядник",
  community: "Громада",
  architect: "Архітектор",
  private_client: "Приватний клієнт",
  business: "Бізнес",
  other: "Інше",
  unknown: "Не визначено",
};

const relationshipStatusLabels: Record<string, string> = {
  regular: "Звичайний",
  returning: "Постійний клієнт",
  partner: "Партнер",
  dealer: "Дилер",
  vip: "VIP",
  other: "Інше",
};

function asString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  return null;
}

function normalizeCurrency(value: unknown) {
  const currency = asString(value)?.toUpperCase();
  return currency && ["UAH", "EUR", "USD"].includes(currency) ? currency : null;
}

function normalizeLead(row: Row): ReconciliationLead | null {
  const id = asString(row.id);
  const publicId = asString(row.public_id)?.toUpperCase();
  const clientId = asString(row.client_id);
  const status = asString(row.status);
  const updatedAt = asString(row.updated_at);

  if (!id || !publicId || !clientId || !status || !updatedAt) {
    return null;
  }

  return {
    id,
    publicId,
    clientId,
    status,
    productInterest: asString(row.product_interest),
    productInterestOther: asString(row.product_interest_other),
    projectTitle: asString(row.project_title),
    proposalAmount: asNumber(row.proposal_amount),
    proposalCurrency: normalizeCurrency(row.proposal_currency),
    wonAmount: asNumber(row.won_amount),
    wonCurrency: normalizeCurrency(row.won_currency),
    updatedAt,
  };
}

function normalizeLink(row: Row): DealLink | null {
  const leadId = asString(row.lead_id);
  const dealId = asString(row.deal_id);
  return leadId && dealId
    ? { leadId, dealId, crmStateHash: asString(row.crm_state_hash) }
    : null;
}

function getCrmStateHash(lead: ReconciliationLead) {
  return createHash("sha256")
    .update(JSON.stringify({
      productInterest: lead.productInterest,
      status: lead.status,
      proposalAmount: lead.proposalAmount,
      proposalCurrency: lead.proposalCurrency,
      wonAmount: lead.wonAmount,
      wonCurrency: lead.wonCurrency,
    }))
    .digest("hex");
}

function getExactDealName(deal: LeelooDeal) {
  return deal.deal_name?.trim().toUpperCase() ?? "";
}

function chooseCanonicalDeal(lead: ReconciliationLead, deals: LeelooDeal[], link?: DealLink) {
  const matches = deals.filter((deal) => getExactDealName(deal) === lead.publicId);

  if (!matches.length) {
    return { deal: null, conflict: null };
  }

  const linked = link ? matches.find((deal) => deal.deal_id === link.dealId) : null;
  if (linked) {
    return { deal: linked, conflict: null };
  }

  if (matches.length === 1) {
    return { deal: matches[0], conflict: null };
  }

  const active = matches.filter((deal) => Number(deal.value ?? 0) !== 0);
  if (active.length === 1) {
    return { deal: active[0], conflict: null };
  }

  return {
    deal: null,
    conflict: `Found ${matches.length} equally plausible Leeloo deals`,
  };
}

function buildReversePatch(
  lead: ReconciliationLead,
  deal: LeelooDeal,
  statusName: string | null,
) {
  const patch: Record<string, unknown> = {};
  const fields: string[] = [];
  const crmDirection = resolveCrmDirection(deal.sales_plan_id);
  const crmStatus = statusName
    ? resolveCrmStatus(statusName, lead.status)
    : null;

  if (crmDirection && crmDirection !== lead.productInterest) {
    patch.product_interest = crmDirection;
    fields.push("product_interest");
  }

  if (crmStatus && crmStatus !== lead.status) {
    patch.status = crmStatus;
    fields.push("status");
  }

  const effectiveStatus = crmStatus ?? lead.status;
  const parsedValue = asNumber(deal.value);
  const value = parsedValue !== null && parsedValue > 0 ? parsedValue : null;
  const currency = normalizeCurrency(deal.currency);

  if (value !== null && effectiveStatus === "won") {
    if (value !== lead.wonAmount) {
      patch.won_amount = value;
      fields.push("won_amount");
    }
    if (currency && currency !== lead.wonCurrency) {
      patch.won_currency = currency;
      fields.push("won_currency");
    }
  } else if (value !== null) {
    if (value !== lead.proposalAmount) {
      patch.proposal_amount = value;
      fields.push("proposal_amount");
    }
    if (currency && currency !== lead.proposalCurrency) {
      patch.proposal_currency = currency;
      fields.push("proposal_currency");
    }
  }

  return { patch, fields };
}

function applyPatchToLead(lead: ReconciliationLead, patch: Record<string, unknown>) {
  return normalizeLead({
    id: lead.id,
    public_id: lead.publicId,
    client_id: lead.clientId,
    status: patch.status ?? lead.status,
    product_interest: patch.product_interest ?? lead.productInterest,
    product_interest_other: lead.productInterestOther,
    project_title: lead.projectTitle,
    proposal_amount: patch.proposal_amount ?? lead.proposalAmount,
    proposal_currency: patch.proposal_currency ?? lead.proposalCurrency,
    won_amount: patch.won_amount ?? lead.wonAmount,
    won_currency: patch.won_currency ?? lead.wonCurrency,
    updated_at: new Date().toISOString(),
  }) ?? lead;
}

async function loadClientLeads(clientId: string) {
  const rows = await selectSupabaseRows({
    table: "leads",
    select:
      "id,public_id,client_id,status,product_interest,product_interest_other,project_title,proposal_amount,proposal_currency,won_amount,won_currency,updated_at",
    filters: { client_id: clientId },
    rawFilters: { archived_at: "is.null" },
    order: "updated_at.desc",
    limit: 500,
  });

  return rows.map(normalizeLead).filter(Boolean) as ReconciliationLead[];
}

async function loadClientClassification(clientId: string): Promise<ClientClassification> {
  const rows = await selectSupabaseRows({
    table: "clients",
    select: "client_type,client_type_other,relationship_status,relationship_status_other",
    filters: { id: clientId },
    limit: 1,
  });
  const row = rows[0] ?? {};

  return {
    clientType: asString(row.client_type) ?? "unknown",
    clientTypeOther: asString(row.client_type_other),
    relationshipStatus: asString(row.relationship_status) ?? "regular",
    relationshipStatusOther: asString(row.relationship_status_other),
  };
}

async function loadClientLinks(clientId: string) {
  const rows = await selectSupabaseRows({
    table: "leeloo_deal_links",
    select: "lead_id,deal_id,crm_state_hash",
    filters: { client_id: clientId },
    limit: 500,
  });

  return rows.map(normalizeLink).filter(Boolean) as DealLink[];
}

async function saveDealLink({
  lead,
  personId,
  deal,
  source,
  reverseSynced,
}: {
  lead: ReconciliationLead;
  personId: string;
  deal: LeelooDeal;
  source: "matched" | "crm" | "leeloo";
  reverseSynced?: boolean;
}) {
  const now = new Date().toISOString();
  await upsertSupabaseRows({
    table: "leeloo_deal_links",
    onConflict: "lead_id",
    payload: {
      lead_id: lead.id,
      client_id: lead.clientId,
      person_id: personId,
      deal_id: deal.deal_id,
      sales_plan_id: deal.sales_plan_id,
      status_id: deal.status_id,
      value: deal.value ?? null,
      currency: normalizeCurrency(deal.currency),
      crm_state_hash: getCrmStateHash(lead),
      last_source: source,
      last_leeloo_seen_at: now,
      ...(source === "crm" ? { last_crm_pushed_at: now } : {}),
      ...(reverseSynced ? { last_reverse_sync_at: now } : {}),
    },
  });
}

function getDirectionLabel(lead: ReconciliationLead) {
  if (lead.productInterest !== "Інше") {
    return lead.productInterest ?? "Напрям не вказано";
  }

  return lead.productInterestOther
    ? `Інше: ${lead.productInterestOther}`
    : "Інше";
}

function formatClassificationValue(
  value: string,
  other: string | null,
  labels: Record<string, string>,
) {
  return value === "other" && other
    ? `Інше: ${other}`
    : labels[value] ?? value;
}

function buildClientContext(
  leads: ReconciliationLead[],
  classification: ClientClassification,
) {
  const ordered = [...leads].sort((a, b) => {
    const openDelta = Number(openStatuses.has(b.status)) - Number(openStatuses.has(a.status));
    return openDelta || b.updatedAt.localeCompare(a.updatedAt) || a.publicId.localeCompare(b.publicId);
  });
  const active = ordered.filter((lead) => openStatuses.has(lead.status));
  const activeLabel = active.length === 1
    ? active[0].publicId
    : active.length > 1
      ? `потребує вибору (${active.map((lead) => lead.publicId).join(", ")})`
      : "немає відкритої заявки";
  const visibleState = {
    active: activeLabel,
    clientType: formatClassificationValue(
      classification.clientType,
      classification.clientTypeOther,
      clientTypeLabels,
    ),
    relationshipStatus: formatClassificationValue(
      classification.relationshipStatus,
      classification.relationshipStatusOther,
      relationshipStatusLabels,
    ),
    leads: ordered.map((lead) => ({
      publicId: lead.publicId,
      projectTitle: lead.projectTitle,
      direction: getDirectionLabel(lead),
      status: statusLabels[lead.status] ?? lead.status,
    })),
  };
  const signature = createHash("sha256")
    .update(JSON.stringify(visibleState))
    .digest("hex");
  const lines = [
    "TimberX CRM — TX-заявки клієнта",
    `Тип клієнта: ${visibleState.clientType}`,
    `Статус відносин: ${visibleState.relationshipStatus}`,
    `Активна: ${activeLabel}`,
    "",
    ...visibleState.leads.flatMap((lead) => [
      `${lead.publicId}${lead.projectTitle ? ` · ${lead.projectTitle}` : ""} · ${lead.direction} · ${lead.status}`,
      absoluteUrl(`/admin/leads/${lead.publicId}/`),
    ]),
  ];

  return { signature, text: lines.join("\n") };
}

export async function syncLeelooClientContext({
  clientId,
  personId,
  leads,
}: {
  clientId: string;
  personId: string;
  leads?: ReconciliationLead[];
}) {
  const currentLeads = leads ?? await loadClientLeads(clientId);
  if (!currentLeads.length) {
    return { pushed: false, reason: "no_leads" } as const;
  }

  const classification = await loadClientClassification(clientId);
  const context = buildClientContext(currentLeads, classification);
  const existing = await selectSupabaseRows({
    table: "leeloo_client_contexts",
    select: "signature",
    filters: { client_id: clientId, person_id: personId },
    limit: 1,
  });

  if (asString(existing[0]?.signature) === context.signature) {
    return { pushed: false, reason: "unchanged" } as const;
  }

  const comment = await addLeelooPersonComment(personId, context.text);
  await upsertSupabaseRows({
    table: "leeloo_client_contexts",
    onConflict: "client_id,person_id",
    payload: {
      client_id: clientId,
      person_id: personId,
      signature: context.signature,
      rendered_context: context.text,
      last_comment_id: comment.id ?? null,
      last_pushed_at: new Date().toISOString(),
    },
  });

  return { pushed: true, reason: "changed" } as const;
}

export async function syncLeelooClientContextsForClient({
  clientId,
}: {
  clientId: string;
}) {
  const channels = await selectSupabaseRows({
    table: "leeloo_communication_channels",
    select: "person_id",
    filters: { client_id: clientId },
    order: "is_primary.desc,updated_at.desc",
    limit: 100,
  });
  const personIds = Array.from(
    new Set(channels.flatMap((row) => {
      const personId = asString(row.person_id);
      return personId ? [personId] : [];
    })),
  );
  let pushed = 0;
  let unchanged = 0;

  for (const personId of personIds) {
    const result = await syncLeelooClientContext({ clientId, personId });
    if (result.pushed) {
      pushed += 1;
    } else {
      unchanged += 1;
    }
  }

  return { people: personIds.length, pushed, unchanged };
}

export async function recordCrmDealSync({
  leadId,
  clientId,
  personId,
  result,
}: {
  leadId: string;
  clientId: string;
  personId: string;
  result: LeelooDealSyncResult;
}) {
  const leadRows = await selectSupabaseRows({
    table: "leads",
    select:
      "id,public_id,client_id,status,product_interest,product_interest_other,project_title,proposal_amount,proposal_currency,won_amount,won_currency,updated_at",
    filters: { id: leadId },
    limit: 1,
  });
  const lead = normalizeLead(leadRows[0] ?? {});

  if (!lead) {
    throw new Error("Lead not found while recording Leeloo deal link");
  }

  await saveDealLink({
    lead: { ...lead, clientId },
    personId,
    source: "crm",
    deal: {
      deal_id: result.dealId,
      deal_name: lead.publicId,
      sales_plan_id: result.salesPlanId,
      sales_plan_name: result.salesPlanName,
      status_id: result.statusId,
      status_name: result.statusName,
      value: result.value,
      currency: result.currency,
    },
  });
}

export async function reconcileLeelooDeals({ apply }: { apply: boolean }): Promise<LeelooReconciliationResult> {
  if (!isLeelooConfigured()) {
    throw new Error("Leeloo is not configured");
  }

  const result: LeelooReconciliationResult = {
    apply,
    clients: 0,
    leads: 0,
    matchedDeals: 0,
    updatedLeads: 0,
    unchangedLeads: 0,
    contextsPushed: 0,
    contextsUnchanged: 0,
    conflicts: [],
    changes: [],
    errors: [],
  };
  const channelRows = await selectSupabaseRows({
    table: "leeloo_communication_channels",
    select: "client_id,person_id",
    filters: { is_primary: true },
    order: "updated_at.desc",
    limit: 500,
  });
  const uniqueClients = new Map<string, string>();
  const statusNamesByPlan = new Map<string, Map<string, string>>();

  async function resolveDealStatusName(deal: LeelooDeal) {
    if (deal.status_name?.trim()) {
      return deal.status_name.trim();
    }

    let statusNames = statusNamesByPlan.get(deal.sales_plan_id);
    if (!statusNames) {
      const statuses = await getLeelooSalesPlanStatuses(deal.sales_plan_id);
      statusNames = new Map(statuses.map((status) => [status.status_id, status.status_name]));
      statusNamesByPlan.set(deal.sales_plan_id, statusNames);
    }

    return statusNames.get(deal.status_id) ?? null;
  }

  for (const row of channelRows) {
    const clientId = asString(row.client_id);
    const personId = asString(row.person_id);
    if (clientId && personId && !uniqueClients.has(clientId)) {
      uniqueClients.set(clientId, personId);
    }
  }

  for (const [clientId, personId] of uniqueClients) {
    result.clients += 1;
    try {
    const leads = await loadClientLeads(clientId);
    const links = await loadClientLinks(clientId);
    const linksByLead = new Map(links.map((link) => [link.leadId, link]));
    const deals = await getLeelooPersonDeals(personId);
    result.leads += leads.length;

    for (let index = 0; index < leads.length; index += 1) {
      const lead = leads[index];
      const canonical = chooseCanonicalDeal(lead, deals, linksByLead.get(lead.id));

      if (canonical.conflict) {
        result.conflicts.push({ publicId: lead.publicId, reason: canonical.conflict });
        continue;
      }

      if (!canonical.deal) {
        continue;
      }

      result.matchedDeals += 1;
      const statusName = await resolveDealStatusName(canonical.deal);
      const { patch, fields } = buildReversePatch(lead, canonical.deal, statusName);
      const currentLink = linksByLead.get(lead.id);

      if (
        fields.length &&
        currentLink?.crmStateHash &&
        currentLink.crmStateHash !== getCrmStateHash(lead)
      ) {
        result.conflicts.push({
          publicId: lead.publicId,
          reason: "CRM state changed after the last successful Leeloo sync",
        });
        continue;
      }

      if (!fields.length) {
        result.unchangedLeads += 1;
        if (apply) {
          await saveDealLink({ lead, personId, deal: canonical.deal, source: "matched" });
        }
        continue;
      }

      result.changes.push({ publicId: lead.publicId, fields, dealId: canonical.deal.deal_id });
      if (!apply) {
        continue;
      }

      const before = {
        product_interest: lead.productInterest,
        status: lead.status,
        proposal_amount: lead.proposalAmount,
        proposal_currency: lead.proposalCurrency,
        won_amount: lead.wonAmount,
        won_currency: lead.wonCurrency,
      };
      await updateSupabaseRows({ table: "leads", filters: { id: lead.id }, payload: patch });
      await insertSupabaseRow({
        table: "lead_events",
        payload: {
          client_id: clientId,
          lead_id: lead.id,
          event_type: "leeloo_deal_imported",
          channel: "leeloo",
          source_cta: "scheduled_reconciliation",
          metadata: {
            direction: "leeloo_to_crm",
            changed_fields: fields,
            before,
            after: patch,
            deal_id: canonical.deal.deal_id,
            sales_plan_id: canonical.deal.sales_plan_id,
            status_id: canonical.deal.status_id,
            status_name: statusName,
            value: canonical.deal.value ?? null,
            currency: canonical.deal.currency ?? null,
          },
        },
      });
      leads[index] = applyPatchToLead(lead, patch);
      await saveDealLink({
        lead: leads[index],
        personId,
        deal: canonical.deal,
        source: "leeloo",
        reverseSynced: true,
      });
      result.updatedLeads += 1;
    }

    if (apply && leads.length) {
      const contextResult = await syncLeelooClientContext({ clientId, personId, leads });
      if (contextResult.pushed) {
        result.contextsPushed += 1;
      } else {
        result.contextsUnchanged += 1;
      }
    }
    } catch (error) {
      result.errors.push({
        clientId,
        personId,
        error: error instanceof Error ? error.message : "Unknown reconciliation error",
      });
    }
  }

  return result;
}
