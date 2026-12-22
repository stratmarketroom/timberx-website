import "server-only";

const leelooAppBaseUrl = "https://app.leeloo.ai";
const leelooApiBaseUrl = "https://api.leeloo.ai/api/v2";

export type LeelooServerConfig = {
  apiToken: string;
  apiBaseUrl: string;
};

export type LeelooChatTarget = {
  accountId: string;
  personId: string;
};

export type LeelooPersonAccount = {
  account_id?: string;
  connection_id?: string;
  connection_status?: string;
  from?: string;
};

export type LeelooPerson = {
  id?: string;
  name?: string;
  phone?: string;
  email?: string;
  locale?: string;
  accounts?: LeelooPersonAccount[];
  custom_fields?: Array<Record<string, unknown>>;
};

export type LeelooChatMessage = Record<string, unknown> & {
  id?: unknown;
  text?: unknown;
  type?: unknown;
  read?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

export type LeelooSalesPlanStatus = {
  status_id: string;
  status_name: string;
  order?: number;
  is_failure?: boolean;
};

export type LeelooDeal = {
  deal_id: string;
  deal_name?: string;
  sales_plan_id: string;
  sales_plan_name?: string;
  status_id: string;
  status_name?: string;
  manager_id?: string | null;
  manager_name?: string;
  value?: number | null;
  currency?: string | null;
  source?: string;
  deal_created_at?: string;
};

export type LeelooPersonComment = {
  id?: string;
  text?: string;
  created_at?: string;
};

export type LeelooCustomField = {
  type: "EMAIL" | "PHONE" | "DATE" | "KEYWORD" | "NUMBER";
  name: string;
  value: string;
};

export const timberxProposalTemplateId = "6b280d8d5e2b4d7ecc9cc992";
export const timberxDocumentTemplateId = "6b282837b4497a00b830d360";

export function prepareLeelooMessageText(text: string, channelType?: string | null) {
  const normalizedText = text.replace(/\r\n?/g, "\n").trim();
  const normalizedChannelType = channelType?.trim().toLowerCase() ?? "";
  const isEmailChannel =
    normalizedChannelType.includes("email") ||
    normalizedChannelType.includes("sendgrid") ||
    normalizedChannelType.includes("mandrill");

  if (!isEmailChannel) {
    return normalizedText;
  }

  // Leeloo's email channel can cut the message at an empty paragraph. Keep
  // readable line breaks, but never send consecutive blank lines to SendGrid.
  return normalizedText
    .split("\n")
    .map((line) => line.trim())
    .filter((line, index, lines) => line || (index > 0 && lines[index - 1]))
    .join("\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

export function isLeelooEmailChannel(channelType?: string | null) {
  const normalizedChannelType = channelType?.trim().toLowerCase() ?? "";
  return (
    normalizedChannelType.includes("email") ||
    normalizedChannelType.includes("sendgrid") ||
    normalizedChannelType.includes("mandrill")
  );
}

function requireServerEnv(name: "LEELOO_API_TOKEN") {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`${name} is missing from the server environment`);
  }

  return value;
}

export function isLeelooConfigured() {
  return Boolean(process.env.LEELOO_API_TOKEN?.trim());
}

export function getLeelooServerConfig(): LeelooServerConfig {
  return {
    apiToken: requireServerEnv("LEELOO_API_TOKEN"),
    apiBaseUrl: leelooApiBaseUrl,
  };
}

async function requestLeelooApi<T>(
  path: string,
  init: RequestInit = {},
  errorLabel = "Leeloo API request",
) {
  const config = getLeelooServerConfig();
  const response = await fetch(`${config.apiBaseUrl}${path}`, {
    ...init,
    headers: {
      "X-Leeloo-AuthToken": config.apiToken,
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`${errorLabel} failed: ${response.status} ${responseText}`);
  }

  let payload: {
    status?: number;
    data?: T;
    error?: { code?: string; message?: string };
  };

  try {
    payload = JSON.parse(responseText) as typeof payload;
  } catch {
    throw new Error(`${errorLabel} returned invalid JSON`);
  }

  if (payload.status !== 1 || payload.data === undefined) {
    const details = payload.error?.message ?? payload.error?.code ?? "invalid response";
    throw new Error(`${errorLabel} failed: ${details}`);
  }

  return payload.data;
}

export async function getLeelooSalesPlanStatuses(salesPlanId: string) {
  const normalizedSalesPlanId = salesPlanId.trim();

  if (!normalizedSalesPlanId) {
    throw new Error("Leeloo sales plan status lookup requires salesPlanId");
  }

  const data = await requestLeelooApi<{
    sales_plan_id?: string;
    sales_plan_name?: string;
    statuses?: LeelooSalesPlanStatus[];
  }>(
    `/sales-plans/${encodeURIComponent(normalizedSalesPlanId)}/statuses`,
    {},
    "Leeloo sales plan status lookup",
  );

  if (!Array.isArray(data.statuses)) {
    throw new Error("Leeloo sales plan status lookup returned an invalid response");
  }

  return data.statuses;
}

export async function getLeelooPersonDeals(personId: string) {
  const normalizedPersonId = personId.trim();

  if (!normalizedPersonId) {
    throw new Error("Leeloo deal lookup requires personId");
  }

  return requestLeelooApi<LeelooDeal[]>(
    `/people/${encodeURIComponent(normalizedPersonId)}/deals?limit=100&offset=0`,
    {},
    "Leeloo deal lookup",
  );
}

export async function createLeelooDeal({
  salesPlanId,
  personId,
  statusId,
  dealName,
  value,
  currency,
}: {
  salesPlanId: string;
  personId: string;
  statusId: string;
  dealName: string;
  value?: number | null;
  currency?: string | null;
}) {
  const body: Record<string, unknown> = {
    person_id: personId,
    status_id: statusId,
    deal_name: dealName,
  };

  if (value !== null && value !== undefined) {
    body.value = value;
    body.currency = currency ?? "UAH";
  }

  return requestLeelooApi<LeelooDeal>(
    `/sales-plans/${encodeURIComponent(salesPlanId)}/deals`,
    { method: "POST", body: JSON.stringify(body) },
    "Leeloo deal creation",
  );
}

export async function updateLeelooDeal({
  dealId,
  statusId,
  dealName,
  value,
  currency,
  ignoreActions = true,
}: {
  dealId: string;
  statusId: string;
  dealName: string;
  value?: number | null;
  currency?: string | null;
  ignoreActions?: boolean;
}) {
  const body: Record<string, unknown> = {
    status_id: statusId,
    deal_name: dealName,
    ignore_actions: ignoreActions,
  };

  if (value !== null && value !== undefined) {
    body.value = value;
    body.currency = currency ?? "UAH";
  }

  return requestLeelooApi<LeelooDeal>(
    `/deals/${encodeURIComponent(dealId)}`,
    { method: "PUT", body: JSON.stringify(body) },
    "Leeloo deal update",
  );
}

export async function addLeelooPersonComment(personId: string, comment: string) {
  const normalizedPersonId = personId.trim();
  const normalizedComment = comment.trim();

  if (!normalizedPersonId || !normalizedComment) {
    throw new Error("Leeloo person comment requires personId and comment");
  }

  return requestLeelooApi<LeelooPersonComment>(
    `/people/${encodeURIComponent(normalizedPersonId)}/add-comment`,
    { method: "PUT", body: JSON.stringify({ comment: normalizedComment }) },
    "Leeloo person comment creation",
  );
}

export async function updateLeelooPersonCustomFields(
  personId: string,
  customFields: LeelooCustomField[],
  expected?: { accountId: string; email: string },
) {
  const normalizedPersonId = personId.trim();

  if (!normalizedPersonId || customFields.length === 0) {
    throw new Error("Leeloo custom field update requires personId and fields");
  }

  const person = await requestLeelooApi<LeelooPerson>(
    `/people/${encodeURIComponent(normalizedPersonId)}`,
    {},
    "Leeloo person lookup",
  );
  if (expected) {
    const accounts = person.accounts?.filter(account => isLeelooEmailChannel(account.from ?? ""));
    if ((person.id && person.id !== personId) ||
        (accounts?.length && !accounts.some(account => account.account_id === expected.accountId)) ||
        (person.email && person.email.trim().toLowerCase() !== expected.email.toLowerCase())) {
      throw new Error("Document recipient changed");
    }
  }
  const updatedNames = new Set(customFields.map((field) => field.name));
  const preservedFields = (person.custom_fields ?? []).filter((field) => {
    const name = typeof field.name === "string" ? field.name : "";
    return name && !updatedNames.has(name);
  });

  return requestLeelooApi<LeelooPerson>(
    `/people/${encodeURIComponent(normalizedPersonId)}`,
    {
      method: "PUT",
      body: JSON.stringify({ custom_fields: [...preservedFields, ...customFields] }),
    },
    "Leeloo custom field update",
  );
}

export async function getLeelooPersonByAccountId(accountId: string) {
  const normalizedAccountId = accountId.trim();

  if (!normalizedAccountId) {
    throw new Error("Leeloo person lookup requires accountId");
  }

  const config = getLeelooServerConfig();
  const response = await fetch(
    `${config.apiBaseUrl}/communication-channels/${encodeURIComponent(normalizedAccountId)}/person`,
    {
      headers: {
        "X-Leeloo-AuthToken": config.apiToken,
      },
      cache: "no-store",
    },
  );
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Leeloo person lookup failed: ${response.status} ${responseText}`);
  }

  const payload = JSON.parse(responseText) as {
    status?: number;
    data?: LeelooPerson;
    error?: {
      code?: string;
      message?: string;
    };
  };

  if (payload.status !== 1 || !payload.data) {
    const details = payload.error?.message ?? payload.error?.code;
    throw new Error(
      details
        ? `Leeloo person lookup returned an invalid response: ${details}`
        : "Leeloo person lookup returned an invalid response",
    );
  }

  return payload.data;
}

export async function sendLeelooMessage(accountId: string, text: string) {
  const normalizedAccountId = accountId.trim();
  const normalizedText = text.trim();

  if (!normalizedAccountId || !normalizedText) {
    throw new Error("Leeloo message requires accountId and text");
  }

  const config = getLeelooServerConfig();
  const response = await fetch(`${config.apiBaseUrl}/messages/send-message`, {
    method: "POST",
    headers: {
      "X-Leeloo-AuthToken": config.apiToken,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      account_id: normalizedAccountId,
      text: normalizedText,
    }),
    cache: "no-store",
  });
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Leeloo message send failed: ${response.status} ${responseText}`);
  }

  const payload = JSON.parse(responseText) as {
    status?: number;
    data?: {id?: unknown};
    error?: { code?: string; message?: string };
  };

  if (payload.status !== 1) {
    const details = payload.error?.message ?? payload.error?.code ?? "invalid response";
    throw new Error(`Leeloo message send failed: ${details}`);
  }
  return typeof payload.data?.id === "string" ? payload.data.id : undefined;
}

export async function sendLeelooTemplate(accountId: string, templateId: string) {
  const normalizedAccountId = accountId.trim();
  const normalizedTemplateId = templateId.trim();

  if (!normalizedAccountId || !normalizedTemplateId) {
    throw new Error("Leeloo template send requires accountId and templateId");
  }

  const result=await requestLeelooApi<{id?:unknown}>(
    "/messages/send-template",
    {
      method: "POST",
      body: JSON.stringify({
        account_id: normalizedAccountId,
        template_id: normalizedTemplateId,
      }),
    },
    "Leeloo template send",
  );
  return typeof result?.id === "string" ? result.id : undefined;
}

export async function getLeelooChatMessages({
  communicationChannelId,
  limit = 100,
  offset = 0,
}: {
  communicationChannelId: string;
  limit?: number;
  offset?: number;
}) {
  const normalizedCommunicationChannelId = communicationChannelId.trim();

  if (!normalizedCommunicationChannelId) {
    throw new Error("Leeloo chat history requires communicationChannelId");
  }

  const config = getLeelooServerConfig();
  const params = new URLSearchParams({
    limit: String(Math.min(Math.max(limit, 1), 100)),
    offset: String(Math.max(offset, 0)),
  });
  const response = await fetch(
    `${config.apiBaseUrl}/communication-channels/${encodeURIComponent(normalizedCommunicationChannelId)}/chat-messages?${params.toString()}`,
    {
      headers: {
        "X-Leeloo-AuthToken": config.apiToken,
      },
      cache: "no-store",
    },
  );
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Leeloo chat history failed: ${response.status} ${responseText}`);
  }

  const payload = JSON.parse(responseText) as {
    status?: number;
    data?: LeelooChatMessage[];
    meta?: {
      totalCount?: number;
      filteredCount?: number;
      limit?: number;
      offset?: number;
    };
    error?: { code?: string; message?: string; fields?: Record<string, unknown> };
  };

  if (payload.status !== 1 || !Array.isArray(payload.data)) {
    const details = payload.error?.message ?? payload.error?.code ?? "invalid response";
    throw new Error(`Leeloo chat history failed: ${details}`);
  }

  return {
    messages: payload.data,
    totalCount: payload.meta?.totalCount ?? payload.meta?.filteredCount ?? payload.data.length,
  };
}

export function buildLeelooChatUrl({ accountId, personId }: LeelooChatTarget) {
  const normalizedAccountId = accountId.trim();
  const normalizedPersonId = personId.trim();

  if (!normalizedAccountId || !normalizedPersonId) {
    throw new Error("Leeloo chat URL requires both accountId and personId");
  }

  return `${leelooAppBaseUrl}/chats/all/${encodeURIComponent(normalizedPersonId)}/${encodeURIComponent(normalizedAccountId)}/`;
}

export function parseLeelooChatUrl(value: string): LeelooChatTarget {
  let url: URL;

  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Invalid Leeloo chat URL");
  }

  if (url.origin !== leelooAppBaseUrl) {
    throw new Error("Invalid Leeloo chat URL");
  }

  const match = url.pathname.match(/^\/chats\/all\/([^/]+)\/([^/]+)\/?$/);
  let personId = "";
  let accountId = "";

  try {
    personId = match?.[1] ? decodeURIComponent(match[1]) : "";
    accountId = match?.[2] ? decodeURIComponent(match[2]) : "";
  } catch {
    throw new Error("Invalid Leeloo chat URL");
  }

  if (!personId || !accountId) {
    throw new Error("Invalid Leeloo chat URL");
  }

  return { accountId, personId };
}
