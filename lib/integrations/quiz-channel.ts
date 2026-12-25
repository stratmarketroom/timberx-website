import "server-only";
import { buildLeelooEntryUrl, forms, type LeadAttribution } from "@/lib/lead-system/attribution";
import type { ProductDirection } from "@/lib/product-catalog";

// The hosted LGT issues fresh, single-visitor channel parameters on each page load.
// Never cache or reuse the rendered page, including across requests by the same client.
export function readChannel(html: string, id: string, url: URL) {
  function field(key: string) {
    const raw = html.match(new RegExp('\\bdata-' + key + '="([^"]*)"'))?.[1];
    if (!raw) throw new Error("Missing Leeloo form field");
    return raw.replace(/&#34;|&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  }
  const form = JSON.parse(field("leadgentool"));
  if (form.id !== id || "/" + form.hash !== url.pathname || form.disabled || form.banned ||
      field("traffic-source-hash") !== url.searchParams.get("traffic_mark")) throw new Error("Wrong Leeloo form");
  const connections = JSON.parse(field("connections"));
  const start = JSON.parse(field("encoded-subscribe-data")).telegram;
  const accountId = field("external-account-id");
  const subscribeData = JSON.parse(field("subscribe-data"));
  if (connections.telegram?.info?.username !== "TimberXAssistantBot" || !connections.email?.id ||
      typeof start !== "string" || !/^[\w-]{1,64}$/.test(start) || !/^[a-f0-9]{32}$/.test(accountId) ||
      typeof subscribeData !== "string" || subscribeData.split("_")[1] !== accountId) {
    throw new Error("Invalid Leeloo channel");
  }
  return { telegram: "https://t.me/TimberXAssistantBot?start=" + start, accountId, subscribeData };
}

export async function quizChannel(direction: ProductDirection, sourceCta: string, ticket: string, attribution: Partial<LeadAttribution>) {
  const form = forms[direction];
  const url = new URL(buildLeelooEntryUrl({
    productInterest: direction, sourceCta, quizTicket: ticket, entryUrl: form.url, attribution,
  }));
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error("Leeloo form unavailable");
  return readChannel(await response.text(), form.id, url);
}

export async function requestQuizEmail(channel: ReturnType<typeof readChannel>, email: string) {
  // Same public submission as the TimberX LGT. Do not log the URL or follow redirects.
  const url = new URL("https://go.timberx.com.ua/api/v1/accounts/subscribe-email");
  url.search = new URLSearchParams({
    accountId: channel.accountId, subscribeData: channel.subscribeData, privacyPolicy: "true",
    phone: "", email, name: "", custom_fields: "", from: "email",
  }).toString();
  const result = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(7000) });
  // Only a matching webhook can promote requested to confirmed.
  if (result.status !== 200) return false;
  const data = await result.json().catch(() => null);
  return data !== null && !data.error && data.status !== 0 && data.success !== false;
}
