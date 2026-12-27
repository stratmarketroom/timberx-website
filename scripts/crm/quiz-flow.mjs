// Exercise the route, outbound URL, webhook and SQL together without network access.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

export function quizRuntime(one, { secret, lgtId } = {}) {
  const env = {
    LEELOO_WEBHOOK_SECRET: secret, TIMBERX_TRUSS_LGT_ID: lgtId,
    NEXT_PUBLIC_TRUSS_PILOT: "1", TIMBERX_CRM_SEQUENCE: "1",
    TIMBERX_CRM_MULTI_CHANNEL_SYNC: "1", TIMBERX_QUIZ_CONFIRM: "1",
  };
  const ad = { utmSource: "example", utmContent: "original ad", landingPage: "/first" };
  const window = { sessionStorage: { getItem: () => JSON.stringify(ad) } };
  const modules = new Map([
    ["node:crypto", crypto], ["server-only", {}],
    ["./leeloo-chat-sync", {syncLeelooChatHistory: async () => {}}], ["./leeloo-attachments", {}],
    ["@/lib/rate-limit", { checkRateLimit: () => ({allowed:true}), getClientIp: () => "local" }],
    ["./leeloo", {
      isLeelooEmailChannel: channel => channel === "sendgrid",
      getLeelooPersonByAccountId: async () => ({
        id: "A", email: "example@example.test",
        accounts: [{account_id:"em", from:"Sendgrid", connection_id:"local"},
          {account_id:"tg", from:"Telegram", connection_id:"local"}],
        custom_fields: [{name:"crm_lead_id", value:"TX-1008"}],
      }),
    }],
    ["@/lib/lead-system/leads", {
      findLeadByPublicId: code => one('select id,client_id as "clientId",public_id as "publicId" from leads where public_id=$1',[code]),
    }],
    ["@/lib/lead-system/supabase-rest", {
      intakeRpc: async (name,p) => {
        if (name === "tx_prepare") return (await one("select tx_prepare($1,$2) v",[p.p_retry,p.p_details])).v;
        if (name === "tx_confirm_routed") return (await one("select tx_confirm_routed($1,$2,$3,$4,$5,$6,$7) v",
          [p.p_form,p.p_ticket,p.p_account,p.p_person,p.p_channel,p.p_connection,p.p_email])).v;
        assert.equal(name,"tx_confirm");
        return (await one("select tx_confirm($1,$2,$3,$4,$5,$6) v",
          [p.p_ticket,p.p_account,p.p_person,p.p_channel,p.p_connection,p.p_email])).v;
      },
      selectSupabaseRows: async ({table,filters}) => {
        if (table === "integration_webhook_events") {
          return [await one("select id,status from integration_webhook_events where dedupe_key=$1",[filters.dedupe_key])];
        }
        if (table === "leads") {
          const { rows } = await one(`select coalesce(json_agg(l),'[]') as rows from
            (select id,archived_at from leads where client_id=$1 order by archived_at asc nulls first limit 2) l`,
            [filters.client_id]);
          return rows;
        }
        assert.equal(table,"leeloo_communication_channels");
        const channel = await one("select * from leeloo_communication_channels where account_id=$1",[filters.account_id]);
        return channel ? [channel] : [];
      },
      insertSupabaseRow: async ({table,payload:p}) => {
        if (table === "integration_webhook_events") {
          return [await one(`insert into integration_webhook_events(provider,event_type,dedupe_key,payload,status)
            values($1,$2,$3,$4,$5) returning id`,[p.provider,p.event_type,p.dedupe_key,p.payload,p.status])];
        }
        assert.equal(table,"lead_events");
        return [await one("insert into lead_events(client_id,lead_id,event_type,channel,metadata) values($1,$2,$3,$4,$5) returning lead_id",
          [p.client_id,p.lead_id,p.event_type,p.channel,p.metadata])];
      },
      updateSupabaseRows: async ({table,filters:f,payload:p}) => {
        if (table === "integration_webhook_events") {
          return one(`update integration_webhook_events set client_id=$1,lead_id=$2,status=$3,payload=$4,
            processed_at=$5,last_error=$6 where id=$7 returning id`,
          [p.client_id??null,p.lead_id??null,p.status,p.payload??{},p.processed_at??null,p.last_error??null,f.id]);
        }
        assert.equal(table,"leeloo_communication_channels");
        const row = await one(`update leeloo_communication_channels set channel_type=$1,display_name=$2,
          communication_channel_id=$3 where id=$4 and account_id=$5 and client_id=$6 and person_id=$7 returning id`,
        [p.channel_type,p.display_name,p.communication_channel_id,f.id,f.account_id,f.client_id,f.person_id]);
        assert.equal(row.id,f.id);
      },
    }],
  ]);
  function load(file) {
    const exports = {};
    const code = ts.transpileModule(readFileSync(new URL("../../"+file,import.meta.url),"utf8"),
      {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    vm.runInNewContext(code, { exports, process:{env}, window, URL, Response, Error, Buffer, console:{error:()=>{}},
      require: key => { assert(modules.has(key),key); return modules.get(key); },
    });
    return exports;
  }
  const attribution = load("lib/lead-system/attribution.ts");
  modules.set("@/lib/lead-system/attribution",attribution);
  modules.set("@/lib/typical-projects",load("lib/typical-projects.ts"));
  const {POST} = load("app/api/leads/prepare/route.ts");
  const {syncLeelooWebhookEvent} = load("lib/integrations/leeloo-sync.ts");
  modules.set("@/lib/integrations/leeloo-sync", {syncLeelooWebhookEvent});
  const {POST: webhook} = load("app/api/leeloo/webhook/route.ts");
  return {POST, webhook, attribution, ad, env, syncLeelooWebhookEvent};
}

export async function testQuizFlow(one) {
  const {POST, attribution, ad, syncLeelooWebhookEvent} = quizRuntime(one);
  const ids = new Set();
  for (let i=0; i<2; i++) {
    const request = {...ad, retryId:crypto.randomUUID(), hasConsent:true,
      productInterest:attribution.trussDirection, sourcePage:"/second", sourceCta:"test"};
    const { ticket } = await (await POST({json:async()=>request})).json();
    const url = new URL(attribution.buildLeelooEntryUrl({...request, trussTicket:ticket, entryUrl:attribution.trussEntryUrl}));
    const data = { account_id:i===0?"em":"tg", person_id:"A", connection_id:"local", account_name:"TX-1008",
      leadgentool_name:"Ферми МЗП_Месенджер", utm_marks:{utm_content:url.searchParams.get("utm_content")} };
    for (const created_at of ["first","retry"]) {
      const result = await syncLeelooWebhookEvent({type:"SUBSCRIBE",data:{...data,created_at}});
      ids.add(result.leadId);
      const lead = await one("select * from leads where id=$1",[result.leadId]);
      assert.equal(lead.public_id,"TX-"+(2155+i));
      assert.equal(lead.utm_content,ad.utmContent);
      assert.equal(lead.initial_channel,i===0?"email":"telegram");
      const replay = await syncLeelooWebhookEvent({type:"SUBSCRIBE",data:{...data,created_at}});
      assert.equal(replay.duplicate,true);
    }
  }
  assert.equal(ids.size,2);
  assert.equal((await one(`select count(*)::int n from integration_webhook_events e join leads l on l.id=e.lead_id
    where e.status='processed' and e.client_id=l.client_id and l.public_id in ('TX-2155','TX-2156')`)).n,4);
  assert.equal((await one("select count(*)::int n from clients")).n,1);
  assert.equal((await one("select count(*)::int n from lead_events where event_type='quiz_submitted'")).n,5);
  assert.equal((await one("select count(*)::int n from lead_events e join leads l on l.id=e.lead_id where l.public_id='TX-1008'")).n,0);
  console.log("PASS route -> URL -> synthetic SUBSCRIBE -> PostgreSQL, Email + Telegram, retries and receipts, TX-1008 untouched");
}
