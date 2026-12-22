import "server-only";

// Keep filtering after pilot rollback. Enable only once hidden_at exists.
export const contactSchemaReady = () =>
  process.env.TIMBERX_CRM_CONTACT_SCHEMA === "1";

export function activeContactFilters(): Record<string,string> {
  return contactSchemaReady() ? { hidden_at: "is.null" } : {};
}

export function visibleEmail(address: string | null, contacts: {type:string;value:string}[]) {
  if (!contactSchemaReady()) return true;
  const key = address?.trim().toLowerCase();
  return !!key && contacts.some(c=>c.type==="email" && c.value.trim().toLowerCase()===key);
}
