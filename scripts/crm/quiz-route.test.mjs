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
function load(file, context={}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL("../../"+file,import.meta.url),"utf8"),
    {fileName:file, compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(code, {
    exports, process:{env}, window, URL, Response, ...context,
    require: key => { assert(modules.has(key)); return modules.get(key); },
  });
  return exports;
}
const attribution = load("lib/lead-system/attribution.ts");
modules.set("@/lib/lead-system/attribution",attribution);
modules.set("@/lib/typical-projects",load("lib/typical-projects.ts"));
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
for(const invalid of [{hasConsent:false},{productInterest:"Мономодулі"},{retryId:"invalid"}]){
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
const direct = {kind:"frame_direct",productInterest:attribution.frameDirection,hasConsent:undefined,
  sourceCta:"frame_individual",phone:"123",name:"ignored"};
for(const invalid of [{sourcePage:"/"},{sourceCta:"unknown"},{productInterest:attribution.trussDirection}]){
  assert.equal((await post({...direct,...invalid})).status,400);
}
for (const sourceCta of attribution.frameDirectCtas) {
  assert.equal((await post({...direct,sourceCta})).status,200);
  for(const key of ["email","name","phone","hasConsent"]) assert(!(key in saved.p_details));
}
const routes = Object.values(attribution.tunnelForms).flatMap(({quiz,email})=>[quiz,email]);
assert.deepEqual([...routes].sort(),"893ihl jhtnti ag6c2b 1ei303 otxyt4 e44j09 vy1vvo k5ieap yle2qk hbwgid jto6ee f5zldy".split(" ").sort());
console.log("PASS 12 LGT codes and three direct buttons");

// No browser navigation or network. Exercise the actual button handlers.
modules.set("react",{useState:value=>[value,()=>{}],useRef:current=>({current}),useEffect:()=>{}});
const render=(type,props)=>({type,props});
modules.set("react/jsx-runtime",{jsx:render,jsxs:render});
modules.set("@/lib/analytics",{trackAnalyticsEvent:()=>{}});
for(const sourceCta of [...attribution.frameDirectCtas,...attribution.glulamDirectCtas,...attribution.modularDirectCtas]) {
  const glulam=sourceCta.startsWith("glulam_");
  const modular=sourceCta.startsWith("modular_");
  if(modular) window.location.pathname="/modulni-budynky/";
  if(glulam) window.location.pathname="/kleyeni-konstruktsii/";
  const calls=[],links=[];
  window.location.assign=link=>links.push(new URL(link));
  const {ProjectContact}=load("components/lead-system/project-contact.tsx",{
    crypto,AbortSignal,fetch:async(path,options)=>{
      calls.push({path,body:options.body});
      if(calls.length===1) throw Error("offline");
      return POST({json:async()=>JSON.parse(options.body)});
    },
  });
  const click=ProjectContact({sourceCta,className:"",children:"test"}).props.children[0].props.onClick;
  await Promise.all([click(),click()]);
  assert.equal(links.length,0);
  assert.equal(calls.length,1);
  await click();
  assert.deepEqual(calls[0],calls[1]);
  assert.equal(calls[0].path,"/api/leads/prepare/");
  assert.equal(saved.p_details.sourceCta,sourceCta);
  assert.equal(links.length,1);
  assert.equal(links[0].origin+links[0].pathname,modular?"https://go.timberx.com.ua/vy1vvo":glulam?"https://go.timberx.com.ua/otxyt4":"https://go.timberx.com.ua/ag6c2b");
  assert.equal(links[0].searchParams.get("utm_content"),(modular?"txmod_":glulam?"txglulam_":"txframe_")+ticket.slice(2));
}
console.log("PASS frame, glulam and modular click handlers, double click, offline and retry");

const models=modules.get("@/lib/typical-projects").modularTypicalProjects;
assert.equal(models.length,6);
for (const project of models) {
  const values={productInterest:attribution.modularDirection,sourceCta:"typical_project_estimate",
    sourcePage:"/modulni-budynky/proekty/"+project.slug+"/",projectTitle:"forged"};
  assert.equal((await post(values)).status,200);
  assert.equal(saved.p_details.projectTitle,project.title);
  assert.equal(saved.p_details.projectSlug,project.slug);
  assert.equal((await post({...values,sourcePage:"/monomodul/"})).status,400);
}
assert.equal(attribution.isModularPage("/proekty/panelno-modulnyi-budynok-93m/"),false);
assert.equal(attribution.isModularPage("/monomodul/"),false);
assert.equal(attribution.isModularPage("/modulni-budynky/dlya-gromad/"),false);
assert.equal((await post({kind:"modular_direct",sourceCta:"modular_mobile",sourcePage:"/monomodul/",
  productInterest:attribution.modularDirection})).status,400);
console.log("PASS six modular catalog models and excluded pages");

const frameModels=modules.get("@/lib/typical-projects").generalTypicalProjects.filter(p=>p.category==="frame");
assert.equal(frameModels.length,2);
for(const model of frameModels) {
  const sourcePage="/proekty/"+model.slug+"/";
  assert(attribution.isFramePage(sourcePage));
  assert.equal((await post({...direct,sourcePage})).status,400);
  for(const sourceCta of ["frame_header","frame_mobile"]) {
    assert.equal((await post({...direct,sourcePage,sourceCta})).status,200);
    assert.equal(saved.p_details.projectTitle,model.title);
    assert.equal(saved.p_details.projectSlug,model.slug);
    assert(!("hasConsent" in saved.p_details));
  }
}
for(const sourcePage of ["/","/proekty/","/modulni-budynky/proekty/skaut-50/","/monomodul/"]) {
  assert(!attribution.isFramePage(sourcePage));
  assert.equal((await post({...direct,sourcePage,sourceCta:"frame_header"})).status,400);
}
console.log("PASS frame header routes and model ownership");

for(const sourceCta of [...attribution.generalDirectCtas,...attribution.generalEmailCtas]){
  const email=attribution.generalEmailCtas.includes(sourceCta);
  const links=[];
  window.location.pathname=sourceCta.startsWith("community_")?"/modulni-budynky/dlya-gromad/":sourceCta.startsWith("crew_")?"/rishennia/dlya-bryhad/":sourceCta.startsWith("factory_")?"/rishennia/dlya-zavodiv-ta-vyrobnytstv/":sourceCta.startsWith("builders_")?"/rishennia/dlya-budivelnykh-kompaniy/":
    sourceCta.startsWith("contacts_")?"/contacts/":
    sourceCta.startsWith("production_")?"/technologies/":sourceCta==="footer_email"?"/modulni-budynky/":"/";
  window.location.assign=url=>links.push(new URL(url));
  const {ProjectContact}=load("components/lead-system/project-contact.tsx",{
    crypto,AbortSignal,fetch:async(path,options)=>POST({json:async()=>JSON.parse(options.body)}),
  });
  const click=ProjectContact({sourceCta,className:"",children:"test"}).props.children[0].props.onClick;
  await Promise.all([click(),click()]);
  assert.equal(links.length,1);
  assert.equal(links[0].pathname,email?"/f5zldy":"/jto6ee");
  assert.equal(links[0].searchParams.get("utm_content"),(email?"txmail_":"txsite_")+ticket.slice(2));
  assert.equal(saved.p_details.sourceCta,sourceCta);
  if (sourceCta.startsWith("community_") || sourceCta.startsWith("crew_") || sourceCta.startsWith("builders_") || sourceCta.startsWith("factory_")) {
    assert.equal((await post({...saved.p_details,sourcePage:"/contacts/",retryId:crypto.randomUUID()})).status,400);
  }
  assert.equal(saved.p_details.utmContent,"ad 1");
  assert(!("hasConsent" in saved.p_details));
}
assert.equal((await post({sourcePage:"/",kind:"general_direct",sourceCta:"contacts_email",productInterest:"Інше"})).status,400);
assert.throws(()=>attribution.buildLeelooEntryUrl({generalTicket:ticket,productInterest:"Інше",sourceCta:"contacts_email",entryUrl:attribution.leelooSiteEntryUrl}));
console.log("PASS general buttons, combined and direct Email forms, invalid source, click deduplication");

// Exercise the actual desktop and mobile menus, including their ProjectContact handlers.
const trussPage = "/derevyani-fermy-mzp/";
modules.set("next/navigation",{usePathname:()=>window.location.pathname});
const analytics = [];
modules.set("@/lib/analytics",{trackAnalyticsEvent:(name,data)=>analytics.push([name,data.source_cta])});
const outgoing = [];
window.location.assign = url => outgoing.push(new URL(url));
modules.set("./project-contact",load("components/lead-system/project-contact.tsx",{
  crypto,AbortSignal,fetch:async(path,options)=>{
    assert.equal(path,"/api/leads/prepare/");
    return POST({json:async()=>JSON.parse(options.body)});
  },
}));
const {MessengerQuickLinks} = load("components/lead-system/messenger-quick-links.tsx");
for (const [layout,sourceCta,path] of [["compact","truss_header",trussPage],["mobile","truss_mobile",trussPage.slice(0,-1)]]) {
  window.location.pathname=path;
  const [contact,viber]=MessengerQuickLinks({layout}).props.children;
  assert.match(viber.props.href,/^viber:/);
  assert.equal(contact.props.sourceCta,sourceCta);
  const button=contact.type(contact.props).props.children[0];
  assert.equal(button.props["data-truss-contact"],sourceCta);
  await Promise.all([button.props.onClick(),button.props.onClick()]);
  assert.equal(outgoing.length,1);
  const url=outgoing.pop();
  assert.equal(url.origin+url.pathname,"https://go.timberx.com.ua/893ihl");
  assert.equal(url.searchParams.get("product_interest"),attribution.trussDirection);
  assert.equal(url.searchParams.get("utm_content"),"roof_"+ticket.slice(2));
  assert.equal(saved.p_details.kind,"truss_direct");
  assert.equal(saved.p_details.sourcePage,path);
  assert.equal(saved.p_details.sourceCta,sourceCta);
  assert.equal(saved.p_details.utmContent,"ad 1");
  assert(!("phone" in saved.p_details));
  assert.deepEqual(analytics.pop(),["truss_contact_click",sourceCta]);
}
for (const [path,form] of [["/","jto6ee"],["/rishennia/dlya-bryhad/","jto6ee"],["/modulni-budynky/dlya-gromad/","jto6ee"],["/modulni-budynky/proekty/skaut-50/","vy1vvo"],
  ["/proekty/panelno-modulnyi-budynok-93m/","ag6c2b"],["/kleyeni-konstruktsii/","otxyt4"],[trussPage,"893ihl"]]) {
  window.location.pathname=path;
  for (const layout of ["compact","mobile"]) {
    const [contact,viber]=MessengerQuickLinks({layout}).props.children;
    assert.match(viber.props.href,/^viber:/);
    for(const index of [0,1]) {
      const buttons=contact.type(contact.props).props.children;
      assert.match(buttons[0].props["aria-label"],/^Telegram/);
      assert.match(buttons[1].props["aria-label"],/^Email/);
      await Promise.all([buttons[index].props.onClick(),buttons[1-index].props.onClick()]);
      assert.equal(outgoing.length,1);
      assert.equal(outgoing.pop().pathname,"/"+form);
      assert.equal(saved.p_details.sourceCta,contact.props.sourceCta);
      assert.equal(saved.p_details.sourcePage,path);
    }
  }
}
console.log("PASS Telegram and Email share a single request on all seven tested header routes, Viber stays direct");
const trussDirect={kind:"truss_direct",sourceCta:"truss_header",sourcePage:trussPage,hasConsent:undefined};
for (const invalid of [{sourcePage:"/"},{sourceCta:"frame_mobile"},{productInterest:"Інше"},{kind:undefined,hasConsent:true}]) {
  assert.equal((await post({...trussDirect,...invalid})).status,400);
}
const generalOnTruss={kind:"general_direct",productInterest:"Інше",sourcePage:trussPage};
assert.equal((await post({...generalOnTruss,sourceCta:"general_header"})).status,400);
assert.equal((await post({...generalOnTruss,sourceCta:"footer_email"})).status,200);
env.NEXT_PUBLIC_TRUSS_PILOT="0";
assert.equal((await post(trussDirect)).status,400);
console.log("PASS desktop and mobile truss menus, analytics, double click, CTA validation and unchanged footer Email");

modules.set("@/lib/product-catalog",load("lib/product-catalog.ts"));
env.NEXT_PUBLIC_TRUSS_PILOT="1";
const {EstimateQuiz}=load("components/lead-system/estimate-quiz.tsx");
function elements(node) {
  if(Array.isArray(node)) return node.flatMap(elements);
  if(!node?.props) return [];
  return [node,...elements(node.props.children)];
}
for(const path of ["/","/cases/","/rishennia/dlya-bryhad/","/modulni-budynky/dlya-gromad/"]) {
  window.location.pathname=path;
  for(const productInterest of [undefined,...modules.get("@/lib/product-catalog").productDirectionOptions]) {
    const form=EstimateQuiz({productInterest});
    const nodes=elements(form);
    const legacy=productInterest==="Мономодулі";
    assert.equal(nodes.find(n=>n.props.placeholder==="+380...").props.required,legacy);
    assert.equal(nodes.some(n=>n.props.type==="email"),legacy);
    assert.equal(nodes.find(n=>n.props.type==="submit").props.children,legacy?"Надіслати запит":"Обрати канал зв’язку");
  }
}
modules.set("@/lib/lead-system/file-shares",{});
modules.set("@/lib/admin/upload-batch",{});
const files=load("app/files/[token]/route.ts");
const unavailable=await files.GET(null,{params:Promise.resolve({token:"invalid"})});
assert.equal(unavailable.status,410);
assert.match(await unavailable.text(),/mailto:office@timberx\.com\.ua/);
console.log("PASS phone and email on initial quiz, five directions, unchanged monomodules and public document fallback");
modules.set("react",{useState:()=>["error",()=>{}],useRef:current=>({current}),useEffect:()=>{}});
const errorContact=load("components/lead-system/project-contact.tsx").ProjectContact({sourceCta:"general_header"});
assert.equal(elements(errorContact).find(n=>n.type==="a").props.href,"mailto:office@timberx.com.ua");
