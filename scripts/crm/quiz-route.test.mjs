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
    exports, process:{env}, window, URL, Response,
    require: key => { assert(modules.has(key)); return modules.get(key); },
  });
  return exports;
}
const attribution = load("lib/lead-system/attribution.ts");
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
for(const invalid of [{hasConsent:false},{productInterest:"Інше"},{retryId:"invalid"}]){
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
  sourceCta:"test",trussTicket:response.ticket,productInterest:input.productInterest}));
assert.equal(link.origin+link.pathname,"https://go.timberx.com.ua/893ihl");
assert.equal(saved.p_details.utmContent,"ad 1");
assert.equal(link.searchParams.has("crm_lead_id"),false);
assert.equal(link.searchParams.get("utm_content"),"roof_"+ticket.slice(2));
assert.equal(link.searchParams.get("utm_source"),"test");
const legacy = new URL(attribution.buildLeelooEntryUrl({sourceCta:"test",leadPublicId:"TX-1008"}));
assert.equal(legacy.searchParams.get("utm_content"),"ad 1");
assert.equal(legacy.searchParams.get("crm_lead_id"),"TX-1008");
assert.throws(()=>attribution.buildLeelooEntryUrl({sourceCta:"test",trussTicket:ticket}));
assert.equal(link.searchParams.get("product_interest"),input.productInterest);
assert(!link.href.includes("hidden"));
console.log("PASS gated route, consent, no phone, allowed fields, truss override, UTM and ticket");
assert.equal(attribution.frameProjectEmailUrl,attribution.emailProjectLeelooEntryUrl);
env.NEXT_PUBLIC_FRAME_EMAIL="1";
assert.equal(load("lib/lead-system/attribution.ts").frameProjectEmailUrl,"https://go.timberx.com.ua/1ei303");
const routes = Object.values(attribution.tunnelForms).flatMap(({quiz,email})=>[quiz,email]);
assert.deepEqual([...routes].sort(),"893ihl jhtnti ag6c2b 1ei303 otxyt4 e44j09 vy1vvo k5ieap yle2qk hbwgid jto6ee f5zldy".split(" ").sort());
console.log("PASS 12 LGT codes and independent frame Email switch");
