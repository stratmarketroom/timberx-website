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
    error?: { code?: string; message?: string };
  };

  if (payload.status !== 1) {
    const details = payload.error?.message ?? payload.error?.code ?? "invalid response";
    throw new Error(`Leeloo message send failed: ${details}`);
  }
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
