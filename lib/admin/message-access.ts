import "server-only";
import { contactsEnabled } from "./contact-preview";
const chatOrigin = "http://127.0.0.1:3490";
export const demoOrigin =
  process.env.NEXT_PUBLIC_SUPABASE_URL === chatOrigin
    ? chatOrigin
    : "http://127.0.0.1:3486";
export function chatEnabled() {
  return (
    messagesEnabled() &&
    demoOrigin === chatOrigin &&
    process.env.TIMBERX_CRM_CHAT === "1"
  );
}
export function messagesEnabled() {
  return (
    contactsEnabled() &&
    process.env.TIMBERX_CRM_MESSAGES === "1" &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === demoOrigin &&
    process.env.SUPABASE_SERVICE_ROLE_KEY === "demo-no-api-key"
  );
}
