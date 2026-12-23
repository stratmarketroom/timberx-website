import "server-only";
export async function listMutation(
  code: string,
  actor: string,
  data: Record<string, unknown>,
) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || process.env.TIMBERX_CRM_SIMPLE_LIST !== "1")
    throw Error("Unavailable");
  const result = await fetch(
    process.env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/rpc/crm_list_action",
    {
      method: "POST",
      redirect: "error",
      headers: {
        apikey: key,
        authorization: "Bearer " + key,
        "content-type": "application/json",
      },
      body: JSON.stringify({ p_code: code, p_actor: actor, p_data: data }),
    },
  );
  const value = await result.json();
  if (!result.ok)
    throw Error(value?.code === "40001" ? "Stale list" : "Action failed");
  return value as { version?: string; updated?: boolean };
}
