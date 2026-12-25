import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const env = {};
const modules = new Map();
const window = {
  location: { pathname: "/karkasno-panelni-budynky/" },
  sessionStorage: { getItem: () => JSON.stringify({utmSource:"test",utmContent:"ad 1"}) },
};
function load(file) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL("../../"+file,import.meta.url),"utf8"),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(code, {
    exports, process:{env}, window, URL, Response, URLSearchParams, AbortSignal, fetch:(...args)=>fetch(...args),
    require: key => { assert(modules.has(key)); return modules.get(key); },
  });
  return exports;
}
const attribution = load("lib/lead-system/attribution.ts");
modules.set("@/lib/lead-system/quiz-fields",load("lib/lead-system/quiz-fields.ts"));
modules.set("@/lib/lead-system/attribution",attribution);
modules.set("@/lib/rate-limit",{checkRateLimit:()=>({allowed:true}),getClientIp:()=>"local"});
let saved;
const ticket = "Q-" + crypto.randomUUID();
modules.set("@/lib/lead-system/supabase-rest",{intakeRpc:async(name, args)=>{
  assert.equal(name,"tx_prepare");
  saved=args;
  return ticket;
}});
const { POST }=load("app/api/leads/prepare/route.ts");
const input={retryId:crypto.randomUUID(),hasConsent:true,productInterest:attribution.trussDirection,
  sourcePage:window.location.pathname,landingPage:"/first",utmSource:"test",utmContent:"ad 1",email:"hidden@example.test",client_id:"forged"};
const post = (values={}) => POST({json:async()=>({...input,...values})});
assert.equal((await post()).status,503);
Object.assign(env,{NEXT_PUBLIC_TRUSS_PILOT:"1",TIMBERX_CRM_SEQUENCE:"1",TIMBERX_CRM_MULTI_CHANNEL_SYNC:"1",TIMBERX_QUIZ_CONFIRM:"1"});
for(const invalid of [{hasConsent:false},{productInterest:"unsupported"},{retryId:"invalid"}]){
  assert.equal((await post(invalid)).status,400);
}
assert.equal(saved,undefined);
const response=await (await post()).json();
assert.equal(response.ticket,ticket);
assert.equal(saved.p_details.phone,null);
assert.equal(saved.p_details.email,undefined);
assert.equal(saved.p_details.client_id,undefined);
assert.equal(saved.p_details.landingPage,"/first");
assert.equal(saved.p_details.sourcePage,input.sourcePage);
const link=new URL(attribution.buildLeelooEntryUrl({entryUrl:attribution.trussEntryUrl,
  sourceCta:"test",quizTicket:response.ticket,productInterest:input.productInterest}));
assert.equal(link.origin+link.pathname,"https://go.timberx.com.ua/893ihl");
assert.equal(saved.p_details.utmContent,"ad 1");
assert.equal(link.searchParams.has("crm_lead_id"),false);
assert.equal(link.searchParams.get("utm_content"),"roof_"+ticket.slice(2));
assert.equal(link.searchParams.get("utm_source"),"test");
const legacy = new URL(attribution.buildLeelooEntryUrl({sourceCta:"test",leadPublicId:"TX-1008"}));
assert.equal(legacy.searchParams.get("utm_content"),"ad 1");
assert.equal(legacy.searchParams.get("crm_lead_id"),"TX-1008");
assert.throws(()=>attribution.buildLeelooEntryUrl({sourceCta:"test",quizTicket:ticket}));
assert.equal(link.searchParams.get("product_interest"),input.productInterest);
assert(!link.href.includes("hidden"));
console.log("PASS gated route, consent, no phone, allowed fields, truss override, UTM and ticket");

let received;
modules.set("@/lib/lead-system/supabase-rest",{intakeRpc:async(name, args)=>{
  assert.equal(name,"tx_quiz_recovery");
  received=args;
  return args.p_email ? "saved" : "pending";
}});
const recovery=load("app/api/leads/recovery/route.ts");
const recover=(values={})=>recovery.POST({json:async()=>({retryId:input.retryId,ticket,...values})});
for (const invalid of [{retryId:""}, {ticket:"invalid"}, {email:"not an address"}, {email:42}]) {
  assert.equal((await recover(invalid)).status,400);
}
assert.equal(received,undefined);
assert.deepEqual(await (await recover()).json(),{status:"pending"});
assert.deepEqual(await (await recover({email:" test@example.test "})).json(),{status:"saved"});
assert.equal(received.p_retry,input.retryId);
assert.equal(received.p_ticket,ticket.slice(2));
assert.equal(received.p_email,"test@example.test");
console.log("PASS recovery validation, private response and normalized Email");

const calls = [];
const jobs = [];
modules.set("next/server",{after:job=>jobs.push(job)});
modules.set("server-only",{});
let replay=false, outage=false;
modules.set("@/lib/lead-system/supabase-rest",{
  registerQuizEmail:async(key,details,email)=>{
    assert.equal(email,"test@example.test");
    assert.equal(details.utmContent,"ad 1");
    assert.equal(details.email,undefined);
    calls.push("crm");
    return replay?{code:"TX-1234"}:{code:"TX-1234",ticket};
  },
  intakeRpc:async()=>ticket,
  updateSupabaseRows:async({payload,filters})=>{
    assert.equal(filters.email_state,"queued");
    calls.push(payload.email_state);
  },
});
const fetch=async url=>{
  if(url.pathname==="/api/v1/accounts/subscribe-email"){
    assert.equal(url.searchParams.get("email"),"test@example.test");
    calls.push("email");
    return Response.json({status:1});
  }
  calls.push("form");
  if(outage)throw Error("offline");
  assert.equal(url.searchParams.get("utm_source"),"test");
  assert.equal(url.searchParams.get("utm_content"),"roof_"+ticket.slice(2));
  assert.equal(url.searchParams.get("traffic_mark"),"qci28l");
  const account="a".repeat(32);
  const fields={
    "leadgentool":{id:attribution.forms[attribution.trussDirection].id,hash:"893ihl"},
    connections:{telegram:{info:{username:"TimberXAssistantBot"}},email:{id:"em"}},
    "encoded-subscribe-data":{telegram:"start_test"},"subscribe-data":"data_"+account+"_",
  };
  return new Response('<div data-external-account-id="'+account+'" data-traffic-source-hash="qci28l" '+
    Object.entries(fields).map(([k,v])=>'data-'+k+'="'+JSON.stringify(v).replaceAll('"','&#34;')+'"').join(" ")+"></div>");
};
modules.set("@/lib/integrations/quiz-channel",load("lib/integrations/quiz-channel.ts"));
const registration=load("app/api/leads/register/route.ts");
const submit=(data={})=>registration.POST({json:async()=>({...input,email:"TEST@example.test",channel:"email",...data})});
for(const invalid of [{email:"bad"},{channel:"unknown"},{hasConsent:false}])assert.equal((await submit(invalid)).status,400);
assert.deepEqual(await (await submit()).json(),{ok:true,leadPublicId:"TX-1234"});
assert.deepEqual(calls,["crm"]);
await jobs.shift()();
assert.deepEqual(calls.splice(0),["crm","form","email","requested"]);
replay=true;
await submit();
assert.equal(jobs.length,0);
replay=false;
assert.deepEqual(await (await submit({channel:"telegram"})).json(),{ok:true,telegram:"https://t.me/TimberXAssistantBot?start=start_test"});
assert.deepEqual(calls.splice(0),["crm","form"]);
outage=true;
assert.equal((await submit()).status,200);
await jobs.shift()();
assert.deepEqual(calls,["crm","form","failed"]);
assert.equal((await submit({channel:"telegram"})).status,503);
console.log("PASS email saved before LGT, outage, direct Telegram, no repeated delivery");
