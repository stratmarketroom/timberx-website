import "server-only";
import { localCardDemoEnabled, getAdminActorName, getAdminRole } from "./auth";
export function contactsEnabled() {
  return (
    localCardDemoEnabled() &&
    process.env.TIMBERX_CRM_CONTACTS === "1" &&
    [
      "http://127.0.0.1:3484",
      "http://127.0.0.1:3486",
      "http://127.0.0.1:3490",
    ].includes(process.env.NEXT_PUBLIC_SUPABASE_URL || "")
  );
}
export type ContactSnapshot = {
  version: string | null;
  contacts: {
    id: string;
    type: string;
    value: string;
    label: string | null;
    primary: boolean;
    hidden: boolean;
  }[];
  draft: string[];
  log: {
    action: "primary" | "hide" | "restore";
    actor: string;
    created_at: string;
  }[];
};
export async function contactRpc(code: string, data: Record<string, unknown>) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const role = await getAdminRole();
  if (!contactsEnabled() || !key || !role || !/^TX-\d+$/.test(code))
    throw Error("access");
  const actor = await getAdminActorName();
  const response = await fetch(
    process.env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/rpc/crm_contacts",
    {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers: {
        apikey: key,
        authorization: "Bearer " + key,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        p_code: code,
        p_actor: actor,
        p_editor: role + ":" + actor,
        p_data: data,
      }),
    },
  );
  const result = await response.json();
  if (!response.ok) throw Error(result.code);
  return result;
}
export async function contactSnapshot(
  code: string,
): Promise<ContactSnapshot | null> {
  return contactsEnabled() ? await contactRpc(code, { op: "read" }) : null;
}
