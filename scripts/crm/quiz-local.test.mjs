// No network, server, credentials or .env files. All HTTP requests stay in memory.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { quizRuntime } from "./quiz-flow.mjs";

import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const one = async (q, args=[]) => (await db.query(q,args)).rows[0];
const secret = randomUUID();
const lgtId = "local-" + randomUUID();
const {POST, webhook, attribution, ad} = quizRuntime(one, {secret, lgtId});
const request = (path, body, key) => new Request("https://local.invalid/" + path, {
  method:"POST", headers:{"content-type":"application/json", ...(key && {"x-leeloo-webhook-secret":key})},
  body:JSON.stringify(body),
});
async function deliver(body, expected=200, key=secret) {
  const response = await webhook(request("api/leeloo/webhook",body,key));
  assert.equal(response.status,expected);
  return (await response.json()).results?.[0];
}
async function prepare(account) {
  const details = {...ad, retryId:randomUUID(), hasConsent:true, productInterest:attribution.trussDirection,
    sourcePage:"/derevyani-fermy-mzp/", sourceCta:"local_test"};
  const response = await POST(request("api/leads/prepare",details));
  assert.equal(response.status,200);
  const {ticket} = await response.json();
  // Parse the generated URL only. Never visit, log or return the real LGT.
  const link = new URL(attribution.buildLeelooEntryUrl({...details,trussTicket:ticket,entryUrl:attribution.trussEntryUrl}));
  assert.equal(link.pathname,"/893ihl");
  const content = link.searchParams.get("utm_content");
  assert.equal(content,"roof_"+ticket.slice(2));
  return {type:"SUBSCRIBE",data:{account_id:account,connection_id:"local",person_id:"A",
    leadgentool_id:lgtId,utm_marks:{utm_content:content},account_name:"TX-1008"}};
}
const stats = () => one(`select (select count(*)::int from clients) clients,
  (select count(*)::int from leads) leads,
  (select count(*)::int from integration_webhook_events) receipts`);
try {
  for (const file of ["fixtures/quiz-schema.sql","quiz-intake.sql"]) {
    await db.exec(readFileSync(new URL(file,import.meta.url),"utf8"));
  }
  await db.exec("set role service_role");
  const email = await prepare("em");
  await deliver(email,401,"");
  await deliver(email,401,randomUUID());
  await deliver({events:[]},400);
  assert.deepEqual(await stats(),{clients:0,leads:0,receipts:0});
  await deliver({...email,data:{...email.data,leadgentool_id:"other"}},500);
  await deliver({...email,data:{...email.data,utm_marks:{}}},500);
  assert.deepEqual(await stats(),{clients:0,leads:0,receipts:2});
  assert.equal((await one("select count(*)::int n from integration_webhook_events where status='failed'")).n,2);
  console.log("PASS missing/invalid secret, invalid body, wrong form, missing ticket");
  const first = await deliver({events:[email]});
  assert.equal((await deliver(email)).duplicate,true);
  assert.equal((await deliver({...email,data:{...email.data,created_at:"retry"}})).leadId,first.leadId);
  const message = (account_id,text) => deliver({type:"INCOME_MESSAGE",data:{account_id,text}});
  assert.equal((await message("em","Перша відповідь")).leadId,first.leadId);
  const tg = await prepare("tg");
  const second = await deliver({SUBSCRIBE:tg.data});
  assert.equal(second.clientId,first.clientId);
  assert.notEqual(second.leadId,first.leadId);
  assert.equal((await message("tg","Дякую TX-1008")).leadId,null);
  await db.exec("update leads set archived_at=now()");
  assert.equal((await message("em","Після архівування")).leadId,null);
  assert.equal((await stats()).leads,2);
  const third = await deliver(await prepare("em"));
  assert.equal(third.clientId,first.clientId);
  assert.equal(new Set([first.leadId,second.leadId,third.leadId]).size,3);
  const rows = (await db.query("select public_id,initial_channel,utm_content,archived_at from leads order by public_id")).rows;
  assert.deepEqual(rows.map(l=>l.initial_channel),["email","telegram","email"]);
  assert.deepEqual(rows.map(l=>Boolean(l.archived_at)),[true,true,false]);
  assert(rows.every(l=>l.utm_content===ad.utmContent));
  assert.equal((await stats()).clients,1);
  console.log("PASS in-memory webhook: Email -> Telegram -> Email; 1 synthetic client, 3 leads, original UTM, retries and archive");
} finally {
  await db.close();
}
