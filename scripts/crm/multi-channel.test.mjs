import vm from "node:vm";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import crypto from "node:crypto";
import ts from "typescript";
const env = {
  TIMBERX_CRM_MULTI_CHANNEL_SYNC: "1",
  LEELOO_API_TOKEN: "offline",
};
const map = new Map([
  ["node:crypto", crypto],
  ["server-only", {}],
]);
function load(name) {
  const code = ts.transpileModule(
    readFileSync(
      new URL("../../lib/integrations/" + name + ".ts", import.meta.url),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    Error,
    process: { env },
    URL,
    URLSearchParams,
    fetch: fakeFetch,
    require: (n) => {
      assert(map.has(n), n);
      return map.get(n);
    },
  });
  map.set("./" + name, exports);
  return exports;
}
const row = (account_id, person_id = "08", client_id = "client") => ({
  client_id,
  account_id,
  person_id,
});
const acc = (account_id, from, connection_status = "connected") => ({
  account_id,
  from,
  connection_id: "conn-" + account_id,
  connection_status,
});
let rows = [row("tg"), row("em")],
  profile = [acc("tg", "Telegram"), acc("em", "Sendgrid")];
let partial = false;
let history = [],
  attachments = 0,
  broken = new Set(),
  mismatched = new Set(),
  offline = false,
  added = [];
const messages = new Map([["tg:1", { lead_id: "keep" }]]);
async function fakeFetch(raw, init) {
  const url = new URL(raw);
  assert.equal(url.host, "api.leeloo.ai");
  assert(!init.method || init.method === "GET");
  const [, id, api] = url.pathname.match(
    /communication-channels\/([^/]+)\/(person|chat-messages)$/,
  );
  if (api === "person") {
    if (offline) throw Error("offline");
    return Response.json({
      status: 1,
      data: {
        id: mismatched.has(id) ? "wrong" : "08",
        accounts: partial
          ? profile.filter((a) => a.account_id === id)
          : profile,
      },
    });
  }
  history.push(id);
  if (broken.has(id)) throw Error("test failure");
  return Response.json({
    status: 1,
    data: [
      { id: "1", text: "demo" },
      { id: "1", text: "demo" },
    ],
    meta: { totalCount: 1 },
  });
}
map.set("@/lib/lead-system/supabase-rest", {
  selectSupabaseRows: async ({ table, filters, limit }) => {
    if (table === "leads") {
      assert.equal(filters.public_id, "TX-1008");
      return [{ id: "keep", client_id: "client" }];
    }
    assert.equal(table, "leeloo_communication_channels");
    return rows
      .filter((r) => Object.entries(filters).every(([k, v]) => r[k] === v))
      .slice(0, limit ?? 1000);
  },
  insertSupabaseRow: async ({ table, payload }) => {
    assert.equal(table, "leeloo_communication_channels");
    assert.equal(payload.is_primary, false);
    assert.equal(payload.client_id, "client");
    assert(!rows.some((r) => r.account_id === payload.account_id));
    added.push(payload.account_id);
    rows.push(payload);
  },
  upsertSupabaseRows: async ({ table, payload, onConflict }) => {
    assert.equal(table, "leeloo_chat_messages");
    assert.equal(onConflict, "account_id,external_message_id");
    assert.equal(payload.length, 1);
    for (const r of payload) {
      assert(!("lead_id" in r));
      const k = r.account_id + ":" + r.external_message_id;
      messages.set(k, { ...messages.get(k), ...r });
    }
  },
  updateSupabaseRows: async ({ filters }) => {
    assert.equal(filters.client_id, "client");
    assert.equal(filters.person_id, "08");
  },
});
map.set("./leeloo-attachments", {
  syncLeelooClientAttachments: async () => {
    attachments++;
    return { imported: 1 };
  },
});
load("leeloo");
load("leeloo-channel-refresh");
const api = load("leeloo-chat-sync");
async function run(expected, warning) {
  history = [];
  attachments = 0;
  const r = await api.syncAdminLeadChatHistory("TX-1008");
  assert.deepEqual(history.sort(), expected.sort());
  assert.equal(r.warning, warning);
  assert.equal(attachments, expected.some((id) => !broken.has(id)) ? 1 : 0);
  assert.equal(messages.get("tg:1").lead_id, "keep");
}
await run(["tg", "em"]);
assert.equal(added.length, 0);
partial = true;
await run(["tg", "em"]);
partial = false;
profile.push(
  acc("vb", "Viber"),
  acc("wa", "WhatsApp"),
  acc("off", "Viber", "disconnected"),
);
await run(["tg", "em", "vb", "wa"]);
assert.deepEqual(added, ["vb", "wa"]);
await run(["tg", "em", "vb", "wa"]);
assert.equal(added.length, 2);
assert.equal(messages.size, 4);
console.log(
  "PASS Telegram + email -> Viber + WhatsApp, deduplication, bindings, attachments once",
);
broken.add("wa");
await run(["tg", "em", "vb", "wa"], "chat_partial");
broken = new Set(["tg", "em", "vb", "wa"]);
await run([...broken], "chat_unavailable");
broken.clear();
offline = true;
await run(["tg", "em", "vb", "wa"], "chat_partial");
offline = false;
rows.push(row("foreign", "99", "other"));
profile.push(acc("foreign", "WhatsApp"), acc("wrong", "Viber"));
mismatched.add("wrong");
await run(["tg", "em", "vb", "wa"], "chat_partial");
assert.equal(added.length, 2);
profile = profile.slice(0, 4);
profile[2].connection_status = "disconnected";
await run(["tg", "em", "wa"]);
const savedRows = rows;
rows = [row("missing")];
await run([], "chat_unavailable");
rows = savedRows;
env.TIMBERX_CRM_MULTI_CHANNEL_SYNC = "0";
await run(["tg"]);
env.TIMBERX_CRM_MULTI_CHANNEL_SYNC = "1";
rows = [];
await run([]);
console.log(
  "PASS partial and total outages, ownership conflicts, disabled account, rollback, empty client",
);
const tables = {
  leeloo_communication_channels: [
    { ...row("tg"), id: "telegram", is_primary: true },
  ],
  leads: [
    { id: "one", client_id: "client", status: "new", public_id: "TX-1008" },
  ],
  integration_webhook_events: [],
  lead_events: [],
};
profile = [
  acc("tg", "Telegram"),
  acc("em", "Sendgrid"),
  acc("vb", "Viber"),
  acc("wa", "WhatsApp"),
];
const match = (row, filters) =>
  Object.entries(filters).every(([k, v]) => row[k] === v);
map.set("@/lib/lead-system/supabase-rest", {
  selectSupabaseRows: async ({ table, filters }) =>
    tables[table].filter((r) => match(r, filters)),
  insertSupabaseRow: async ({ table, payload }) => {
    if (
      table === "integration_webhook_events" &&
      tables[table].some((r) => r.dedupe_key === payload.dedupe_key)
    )
      throw Error("duplicate key");
    const r = { ...payload, id: crypto.randomUUID() };
    tables[table].push(r);
    return [r];
  },
  updateSupabaseRows: async ({ table, filters, payload }) =>
    tables[table]
      .filter((r) => match(r, filters))
      .forEach((r) => Object.assign(r, payload)),
});
map.set("@/lib/lead-system/leads", {
  createLeadPublicId: async () => "TX-1009",
  findLeadByPublicId: async () => ({ clientId: "other", id: "two" }),
});
const synced = [];
map.set("./leeloo-chat-sync", {
  syncLeelooChatHistory: async (target) => synced.push(target.accountId),
});
const hook = load("leeloo-sync");
const receive = (account_id, text = "тест") =>
  hook.syncLeelooWebhookEvent({
    type: "INCOME_MESSAGE",
    data: { account_id, text },
  });
for (const [id, type] of [
  ["vb", "viber"],
  ["em", "email"],
  ["tg", "telegram"],
  ["wa", "whatsapp"],
]) {
  const result = await receive(id);
  assert.equal(result.clientId, "client");
  assert.equal(result.leadId, "one");
  assert.equal(tables.lead_events.at(-1).channel, type);
  assert.equal(synced.at(-1), id);
  assert.equal((await receive(id)).duplicate, true);
}
assert.equal(tables.leeloo_communication_channels.length, 4);
assert.deepEqual(
  tables.leeloo_communication_channels
    .filter((r) => r.is_primary)
    .map((r) => r.account_id),
  ["tg"],
);
assert.equal(tables.leads.length, 1);
await assert.rejects(receive("vb", "TX-0998"));
assert.equal(tables.integration_webhook_events.at(-1).status, "failed");
const mapped = tables.leeloo_communication_channels.length;
await assert.rejects(
  receive("unknown", "unconfirmed"),
  /Unconfirmed Leeloo channel owner/,
);
assert.equal(tables.leeloo_communication_channels.length, mapped);
assert.equal(tables.leads.length, 1);
tables.leads[0].status = "won";
await receive("wa", "ще одна заявка");
assert.equal(tables.leads[1].initial_channel, "whatsapp");
assert.equal(tables.leads[0].status, "won");
console.log(
  "PASS incoming events, correct source, single client, primary untouched, duplicates, conflict held for review",
);
