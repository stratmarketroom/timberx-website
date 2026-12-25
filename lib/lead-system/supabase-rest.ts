type SupabaseInsertOptions = {
  table: string;
  payload: Record<string, unknown>;
};

type SupabaseUpsertOptions = {
  table: string;
  payload: Record<string, unknown> | Array<Record<string, unknown>>;
  onConflict: string;
};

type SupabaseSelectOptions = {
  table: string;
  select?: string;
  filters?: Record<string, string | number | boolean>;
  rawFilters?: Record<string, string>;
  order?: string;
  limit?: number;
};

type SupabaseMutationOptions = {
  table: string;
  payload?: Record<string, unknown>;
  filters: Record<string, string | number | boolean>;
};

function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey || serviceRoleKey.includes("PASTE_")) {
    throw new Error("Supabase server configuration is missing");
  }

  return {
    url: url.replace(/\/+$/, ""),
    serviceRoleKey,
  };
}

function getSupabaseHeaders() {
  const { serviceRoleKey } = getSupabaseConfig();

  return {
    apikey: serviceRoleKey,
    authorization: `Bearer ${serviceRoleKey}`,
  };
}

export async function selectSupabaseRows({
  table,
  select = "*",
  filters = {},
  rawFilters = {},
  order,
  limit,
}: SupabaseSelectOptions) {
  const { url } = getSupabaseConfig();
  const params = new URLSearchParams({ select });

  for (const [key, value] of Object.entries(filters)) {
    params.set(key, `eq.${String(value)}`);
  }

  for (const [key, value] of Object.entries(rawFilters)) {
    params.set(key, value);
  }

  if (order) {
    params.set("order", order);
  }

  if (limit) {
    params.set("limit", String(limit));
  }

  const response = await fetch(`${url}/rest/v1/${table}?${params.toString()}`, {
    method: "GET",
    headers: getSupabaseHeaders(),
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Supabase select failed: ${response.status} ${responseText}`);
  }

  return JSON.parse(responseText) as Array<Record<string, unknown>>;
}

export async function insertSupabaseRow({ table, payload }: SupabaseInsertOptions) {
  const { url } = getSupabaseConfig();

  const response = await fetch(`${url}/rest/v1/${table}`, {
    method: "POST",
    headers: {
      ...getSupabaseHeaders(),
      "content-type": "application/json",
      prefer: "return=representation",
    },
    body: JSON.stringify(payload),
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Supabase insert failed: ${response.status} ${responseText}`);
  }

  return JSON.parse(responseText) as Array<Record<string, unknown>>;
}

export async function upsertSupabaseRows({
  table,
  payload,
  onConflict,
}: SupabaseUpsertOptions) {
  const { url } = getSupabaseConfig();
  const params = new URLSearchParams({ on_conflict: onConflict });
  const response = await fetch(`${url}/rest/v1/${table}?${params.toString()}`, {
    method: "POST",
    headers: {
      ...getSupabaseHeaders(),
      "content-type": "application/json",
      prefer: "resolution=merge-duplicates,return=representation",
    },
    body: JSON.stringify(payload),
  });
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Supabase upsert failed: ${response.status} ${responseText}`);
  }

  return responseText ? (JSON.parse(responseText) as Array<Record<string, unknown>>) : [];
}

function buildFilteredUrl({
  table,
  filters,
}: {
  table: string;
  filters: Record<string, string | number | boolean>;
}) {
  const { url } = getSupabaseConfig();
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(filters)) {
    params.set(key, `eq.${String(value)}`);
  }

  return `${url}/rest/v1/${table}?${params.toString()}`;
}

export async function updateSupabaseRows({
  table,
  payload = {},
  filters,
}: SupabaseMutationOptions) {
  const response = await fetch(buildFilteredUrl({ table, filters }), {
    method: "PATCH",
    headers: {
      ...getSupabaseHeaders(),
      "content-type": "application/json",
      prefer: "return=representation",
    },
    body: JSON.stringify(payload),
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Supabase update failed: ${response.status} ${responseText}`);
  }

  return responseText ? (JSON.parse(responseText) as Array<Record<string, unknown>>) : [];
}

export async function deleteSupabaseRows({ table, filters }: SupabaseMutationOptions) {
  const response = await fetch(buildFilteredUrl({ table, filters }), {
    method: "DELETE",
    headers: getSupabaseHeaders(),
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Supabase delete failed: ${response.status} ${responseText}`);
  }
}

export async function registerQuizEmail(retry: string, details: Record<string, unknown>, email: string) {
  const { url } = getSupabaseConfig();
  const response = await fetch(`${url}/rest/v1/rpc/tx_register_email`, {
    method: "POST",
    headers: { ...getSupabaseHeaders(), "content-type": "application/json" },
    body: JSON.stringify({p_retry: retry, p_details: details, p_email: email}),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Email registration failed");
  const receipt = await response.json();
  if (!/^TX-\d+$/.test(receipt?.code) ||
      (receipt.ticket !== undefined && !/^Q-[a-f0-9-]{36}$/.test(receipt.ticket))) {
    throw new Error("Invalid registration receipt");
  }
  return receipt as { code: string; ticket?: string };
}

export async function intakeRpc(
  name: "tx_quiz_recovery" | "tx_next_number" | "tx_prepare" | "tx_confirm" | "tx_confirm_form",
  payload: Record<string, unknown> = {},
) {
  const { url } = getSupabaseConfig();
  const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { ...getSupabaseHeaders(), "content-type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`${name} failed (${response.status})`);
  const result: unknown = await response.json();
  if (name === "tx_quiz_recovery") {
    if (typeof result === "string" && ["waiting", "pending", "saved", "confirmed", "unavailable"].includes(result)) return result;
    throw new Error("Invalid quiz recovery response");
  }
  if (name === "tx_prepare" && result === null) return null;
  const pattern = name === "tx_prepare"
    ? /^Q-[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/
    : /^TX-\d+$/;
  if (typeof result !== "string" || !pattern.test(result)) throw new Error("Invalid intake response");
  return result;
}
