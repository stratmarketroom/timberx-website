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
  const link = new URL(attribution.buildLeelooEntryUrl({...details,quizTicket:ticket,entryUrl:attribution.trussEntryUrl}));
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
  await deliver({...email,data:{...email.data,utm_marks:{utm_content:"roof_invalid"}}},500);
  assert.deepEqual(await stats(),{clients:0,leads:0,receipts:2});
  assert.equal((await one("select count(*)::int n from integration_webhook_events where status='failed'")).n,2);
  console.log("PASS missing/invalid secret, invalid body, wrong form, malformed ticket");
  const first = await deliver({events:[email]});
  assert.equal((await deliver(email)).duplicate,true);
  assert.equal((await deliver({...email,data:{...email.data,created_at:"retry"}})).leadId,first.leadId);
  const message = (account_id,text) => deliver({type:"INCOME_MESSAGE",data:{account_id,text}});
  assert.equal((await message("em","Перша відповідь")).leadId,first.leadId);
  for (const form of Object.values(attribution.forms)) {
    for (const id of [form.id, form.emailId]) {
      const direct = await deliver({type:"SUBSCRIBE",data:{account_id:"em",person_id:"A",
        connection_id:"local",leadgentool_id:id,utm_marks:{utm_content:"footer_email"}}});
      assert.equal(direct.clientId,first.clientId);
      assert.equal(direct.leadId,null);
    }
  }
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
  const routes = [
    ["Каркасні будинки", "/karkasno-panelni-budynky/", "ag6c2b", "1ei303"],
    ["Клеєний брус і конструкції", "/kleyeni-konstruktsii/dlya-genpidriadnykiv/", "otxyt4", "e44j09"],
    ["Модульні будинки", "/modulni-budynky/proekty/skaut-50/", "vy1vvo", "k5ieap"],
    ["Мономодулі", "/monomodul/", "yle2qk", "hbwgid"],
    ["Інше", "/contacts/", "jto6ee", "f5zldy"],
    [attribution.trussDirection, "/derevyani-fermy-mzp/", "893ihl", "jhtnti"],
  ];
  const { forms, pageDirection, buildLeelooEntryUrl } = attribution;
  assert.equal(pageDirection("/"), "Інше");
  assert.equal(pageDirection("/unrecognized"), "Інше");
  assert.equal(pageDirection("/proekty/panelno-modulnyi-budynok-93m/"), "Каркасні будинки");
  const ids = new Set();
  const marks = {
    "893ihl":"qci28l", jhtnti:"m8kjnq", ag6c2b:"6jpjg1", "1ei303":"nvt1je",
    otxyt4:"ginke5", e44j09:"1qqyhe", vy1vvo:"aghiu2", k5ieap:"hlzp17",
    yle2qk:"8zoked", hbwgid:"yz58xh", jto6ee:"65ni5e", f5zldy:"xmnb1w",
  };
  for (const [direction, path, combined, mail] of routes) {
    const form = forms[direction];
    assert.equal(pageDirection(path),direction);
    assert.equal(new URL(form.email).pathname,"/"+mail);
    for (const [code, entryUrl] of [[combined,form.url],[mail,form.email]]) {
      assert.equal(new URL(entryUrl).searchParams.get("traffic_mark"),marks[code]);
      const click = new URL(buildLeelooEntryUrl({entryUrl,sourceCta:"project",leadPublicId:"TX-1234"}));
      assert.deepEqual(click.searchParams.getAll("traffic_mark"),[marks[code]]);
      assert.equal(click.searchParams.get("utm_source"),ad.utmSource);
      assert.equal(click.searchParams.get("utm_content"),ad.utmContent);
      assert.equal(click.searchParams.get("crm_lead_id"),"TX-1234");
    }
    assert.equal(new URL(attribution.resolveLeelooSiteEntryUrl(path)).pathname,"/"+combined);
    for (const account of ["tg","em"]) {
      const details = {...ad, retryId:randomUUID(), hasConsent:true, productInterest:direction,
        sourcePage:"/different-page/",sourceCta:"test",projectTitle:"Test",projectCategory:"frame"};
      const {ticket} = await (await POST(request("api/leads/prepare",details))).json();
      const url = new URL(buildLeelooEntryUrl({...details,quizTicket:ticket,entryUrl:form.url}));
      assert.equal(url.pathname,"/"+combined);
      assert.equal(url.searchParams.get("traffic_mark"),marks[combined]);
      const proposal = new URL(buildLeelooEntryUrl({...details,sourceCta:"frame_price",quizTicket:ticket,entryUrl:form.url}));
      assert.deepEqual(proposal.searchParams.getAll("traffic_mark"),[combined==="ag6c2b"?"n56kw8":marks[combined]]);
      assert.equal(proposal.searchParams.get("utm_content"),url.searchParams.get("utm_content"));
      const data={account_id:account,connection_id:"local",person_id:"A",
        leadgentool_id:direction===attribution.trussDirection?lgtId:form.id,
        utm_marks:{utm_content:url.searchParams.get("utm_content")}};
      const wrong = direction==="Інше"?forms["Мономодулі"]:forms["Інше"];
      await deliver({type:"SUBSCRIBE",data:{...data,leadgentool_id:wrong.id}},500);
      await deliver({type:"SUBSCRIBE",data:{...data,leadgentool_id:form.emailId}},500);
      const result = await deliver({type:"SUBSCRIBE",data});
      assert.equal(result.clientId,first.clientId);
      ids.add(result.leadId);
      const row = await one("select * from leads where id=$1",[result.leadId]);
      assert.equal(row.product_interest,direction);
      assert.equal(row.project_title,"Test");
      assert.equal(row.utm_content,ad.utmContent);
      assert.equal(row.initial_channel,account==="tg"?"telegram":"email");
      assert.equal((await deliver({type:"SUBSCRIBE",data})).duplicate,true);
    }
  }
  assert.equal(ids.size,12);
  assert.deepEqual([(await stats()).clients,(await stats()).leads],[1,15]);
  console.log("PASS 6 forms × 2 channels, 6 direct email URLs, project, attribution, wrong forms rejected");
  console.log("PASS in-memory webhook: Email -> Telegram -> Email; 1 synthetic client, 3 leads, original UTM, retries and archive");
  const migration = readFileSync(new URL("./quiz-email-first.sql",import.meta.url),"utf8");
  await db.exec("reset role");
  await db.exec(migration);
  await db.exec(migration);
  await db.exec("set role service_role");
  const register = async (retry,details,email) => (await one("select tx_register_email($1,$2,$3) receipt",[retry,details,email])).receipt;
  const before = await stats();
  for (const [direction] of routes) {
    const details = {...ad,productInterest:direction,hasConsent:true,sourcePage:"/test/",sourceCta:"test"};
    const key = randomUUID();
    const receipt = await register(key,details,"EXAMPLE@example.test");
    assert.match(receipt.code,/^TX-\d+$/);
    const retry = await register(key,details,"example@example.test");
    assert.deepEqual(retry,{code:receipt.code});
    await assert.rejects(register(key,details,"other@example.test"));
    const stored = await one("select * from leads where public_id=$1",[receipt.code]);
    assert.equal(stored.utm_content,ad.utmContent);
    assert.equal(stored.initial_channel,"email");
    const content = (direction===attribution.trussDirection?"roof_":"quiz_")+receipt.ticket.slice(2);
    const data={account_id:"em",connection_id:"local",person_id:"A",email:"example@example.test",
        leadgentool_id:direction===attribution.trussDirection?lgtId:forms[direction].id,
        utm_marks:{utm_content:content}};
    await assert.rejects(one("select tx_confirm_form($1,'em','A','email','local','wrong@example.test',$2)",[receipt.ticket.slice(2),direction]));
    assert.equal((await deliver({type:"SUBSCRIBE",data})).leadId,stored.id);
    assert.equal((await deliver({type:"SUBSCRIBE",data})).duplicate,true);
    assert.equal((await one("select email_state from quiz_attempts where retry_id=$1",[key])).email_state,"confirmed");
  }
  assert.equal((await stats()).leads,before.leads+6);
  assert.equal((await stats()).clients,before.clients);
  const details={...ad,productInterest:"Інше",hasConsent:true};
  const firstEmail = await register(randomUUID(),details,"new@example.test");
  const newAgain = await register(randomUUID(),details,"new@example.test");
  assert.notEqual(newAgain.code,firstEmail.code);
  assert.equal((await stats()).clients,before.clients+1);
  assert.equal((await stats()).leads,before.leads+8);
  assert.equal((await one("select count(*)::int n from quiz_attempts where email_state='queued'")).n,2);
  assert.equal((await one("select has_function_privilege('anon','tx_register_email(uuid,jsonb,text)','execute') access")).access,false);
  console.log("PASS CRM before email, 6 directions, retries, matching webhook, wrong address, repeat contact and no webhook");
} finally {
  await db.close();
}
