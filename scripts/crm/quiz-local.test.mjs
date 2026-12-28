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
const {POST, webhook, attribution, ad, env} = quizRuntime(one, {secret, lgtId});
const request = (path, body, key) => new Request("https://local.invalid/" + path, {
  method:"POST", headers:{"content-type":"application/json", ...(key && {"x-leeloo-webhook-secret":key})},
  body:JSON.stringify(body),
});
async function deliver(body, expected=200, key=secret) {
  const response = await webhook(request("api/leeloo/webhook",body,key));
  assert.equal(response.status,expected);
  return (await response.json()).results?.[0];
}
async function prepare(account, sourceCta, location="Київ", sourcePage="/derevyani-fermy-mzp/", quizCta="local_test") {
  const details = {...ad, retryId:randomUUID(), hasConsent:true, productInterest:attribution.trussDirection,
    sourcePage, ...(sourceCta ? {kind:"truss_direct",sourceCta} : {sourceCta:quizCta,location})};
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
  const tg = await prepare("tg","truss_mobile");
  const second = await deliver({SUBSCRIBE:tg.data});
  assert.equal(second.clientId,first.clientId);
  assert.equal(second.leadId,first.leadId);
  assert.equal((await stats()).leads,1);
  const eventFor = cta => one("select * from lead_events where event_type='truss_contact_confirmed' and source_cta=$1 order by created_at desc limit 1",[cta]);
  const repeatTruss = await eventFor("truss_mobile");
  assert.equal(repeatTruss.metadata.routing,"repeat");
  assert.equal(repeatTruss.source_page,"/derevyani-fermy-mzp/");
  assert.equal(repeatTruss.utm_content,ad.utmContent);
  assert.equal(repeatTruss.landing_page,ad.landingPage);
  assert.equal((await deliver(await prepare("em",null,"Одеса"))).leadId,null);
  const otherSite = await eventFor("local_test");
  assert.equal(otherSite.metadata.routing,"pending");
  assert.equal(otherSite.metadata.location,"Одеса");
  const routeTruss = (event,target) => one("select tx_route_frame_event($1,$2,'test') code",[event.id,target]);
  await routeTruss(otherSite,"TX-1001");
  assert.equal((await routeTruss(repeatTruss,"new")).code,"TX-1002");
  await assert.rejects(routeTruss(repeatTruss,"new"));
  assert.equal((await deliver(await prepare("tg","truss_header"))).leadId,null);
  const pendingTruss = await eventFor("truss_header");
  assert.equal(pendingTruss.metadata.routing,"pending");
  await routeTruss(pendingTruss,"TX-1002");
  console.log("PASS truss quiz and both header routes, cross-channel repeat, location review, manual split and multiple candidates");
  assert.equal((await message("tg","Дякую TX-1008")).leadId,null);
  await db.exec("update leads set archived_at=now()");
  assert.equal((await message("em","Після архівування")).leadId,null);
  assert.equal((await stats()).leads,2);
  const third = await deliver(await prepare("em"));
  assert.equal(third.clientId,first.clientId);
  assert.equal(new Set([first.leadId,second.leadId,third.leadId]).size,2);
  const rows = (await db.query("select public_id,initial_channel,utm_content,archived_at from leads order by public_id")).rows;
  assert.deepEqual(rows.map(l=>l.initial_channel),["email","telegram","email"]);
  assert.deepEqual(rows.map(l=>Boolean(l.archived_at)),[true,true,false]);
  assert(rows.every(l=>l.utm_content===ad.utmContent));
  assert.equal((await stats()).clients,1);
  console.log("PASS in-memory webhook: Email -> Telegram -> Email; 1 synthetic client, 3 leads, original UTM, retries and archive");
  const frame = {...ad, hasConsent:true, productInterest:"Каркасні будинки",
    sourcePage:"/karkasno-panelni-budynky/", sourceCta:"frame_estimate"};
  const submit = details => POST(request("api/leads/prepare",details));
  assert.equal((await submit({...frame,retryId:randomUUID(),hasConsent:false})).status,400);
  // Without a ticket the profile is insufficient to identify a lead.
  for (const id of ["6b200ea38542103b4aa2f647","6b2020f075b7005998c8b5e3"]) {
    const unbound = await deliver({type:"SUBSCRIBE",data:{account_id:"em",person_id:"A",
      connection_id:"local",leadgentool_id:id,created_at:"before-pilot"}});
    assert.equal(unbound.leadId,null);
    assert.equal(unbound.clientId,first.clientId);
  }
  env.NEXT_PUBLIC_TRUSS_PILOT="0";
  const watch = readFileSync(new URL("quiz-watch.sql",import.meta.url),"utf8");
  const noTicket = await deliver({type:"SUBSCRIBE",data:{account_id:"em",person_id:"A",
    connection_id:"local",leadgentool_id:"6b200ea38542103b4aa2f647"}});
  assert.equal(noTicket.leadId,null);
  const route = (id,target) => one("select tx_route_frame_event($1,$2,'test') code",[id,target]);
  let firstFrame;
  for (const account of ["tg","em"]) {
    const details = {...frame,retryId:randomUUID(), sourceCta:account==="tg"?"frame_estimate":"frame_price",
      sourcePage:account==="tg"?frame.sourcePage:"/",location:"Львів",name:"Test"};
    const before=(await stats()).leads;
    const {ticket} = await (await submit(details)).json();
    assert(ticket);
    assert.equal((await stats()).leads,before);
    assert.equal((await one(watch)).state,"waiting");
    assert.equal((await (await submit(details)).json()).ticket,ticket);
    const link = new URL(attribution.buildLeelooEntryUrl({...details,frameTicket:ticket,
      entryUrl:attribution.frameHomesLeelooSiteEntryUrl}));
    assert.equal(link.pathname,"/ag6c2b");
    assert.equal(link.searchParams.get("utm_content"),"txframe_"+ticket.slice(2));
    assert(!link.searchParams.has("traffic_mark"));
    const data = {account_id:account,connection_id:"local",person_id:"A",
      leadgentool_id:"6b200ea38542103b4aa2f647",utm_marks:{utm_content:link.searchParams.get("utm_content")}};
    const event = {type:"SUBSCRIBE",data};
    await deliver({...event,data:{...data,leadgentool_id:lgtId}},500);
    await deliver({...event,data:{...data,leadgentool_id:lgtId,utm_marks:{utm_content:"roof_"+ticket.slice(2)}}},500);
    assert.equal((await one("select lead_id from quiz_attempts where retry_id=$1",[details.retryId])).lead_id,null);
    const result = await deliver(event);
    assert.equal(await one(watch),undefined);
    assert.equal(result.clientId,first.clientId);
    assert.equal((await deliver(event)).duplicate,true);
    const row = await one("select * from leads where id=$1",[result.leadId]);
    assert.equal(row.product_interest,frame.productInterest);
    assert.equal(row.source_cta,"frame_estimate");
    assert.equal(row.utm_content,ad.utmContent);
    assert.equal(row.initial_channel,"telegram");
    const entry=await one("select * from lead_events where source_cta=$1 and lead_id=$2",[details.sourceCta,result.leadId]);
    assert.equal(entry.channel,account==="tg"?"telegram":"email");
    assert.equal(entry.source_page,details.sourcePage);
    assert.equal(entry.metadata.personal_data_consent,true);
    assert.equal(entry.metadata.location,details.location);
    assert.equal((await stats()).leads,4);
    if(account==="tg") firstFrame=result.leadId;
    else {
      assert.equal(result.leadId,firstFrame);
      assert.equal(entry.metadata.routing,"repeat");
      assert.equal((await route(entry.id,"new")).code,"TX-1005");
    }
  }
  assert.equal((await stats()).leads,5);
  assert.equal((await stats()).clients,1);
  console.log("PASS frame Email + Telegram, cross-form rejection, retry, UTM, one lead across channels and manual split");
  async function direct(account,sourceCta) {
    const details={...ad,kind:"frame_direct",sourceCta,productInterest:frame.productInterest,
      sourcePage:frame.sourcePage,retryId:randomUUID(),utmContent:sourceCta};
    const before=(await stats()).leads;
    const {ticket}=await (await submit(details)).json();
    assert(ticket);
    assert.equal((await (await submit(details)).json()).ticket,ticket);
    assert.equal((await stats()).leads,before);
    const link=new URL(attribution.buildLeelooEntryUrl({...details,frameTicket:ticket,
      entryUrl:attribution.frameHomesLeelooSiteEntryUrl}));
    assert.equal(link.pathname,"/ag6c2b");
    const data={account_id:account,connection_id:"local",person_id:"A",leadgentool_id:"6b200ea38542103b4aa2f647",
      utm_marks:{utm_content:link.searchParams.get("utm_content")}};
    const event={type:"SUBSCRIBE",data};
    const result=await deliver(event);
    assert.equal(result.clientId,first.clientId);
    assert.equal((await deliver(event)).duplicate,true);
    assert.equal((await deliver({...event,data:{...data,created_at:"retry"}})).leadId,result.leadId);
    assert.equal((await submit(details)).status,409);
    assert.equal(await one(watch),undefined);
    const row=await one("select * from lead_events where event_type='frame_contact_confirmed' and source_cta=$1 order by created_at desc limit 1",[sourceCta]);
    assert.equal(row.lead_id,result.leadId);
    assert.equal(row.channel,account==="tg"?"telegram":"email");
    assert.equal(row.utm_content,sourceCta);
    assert(!("personal_data_consent" in row.metadata));
    return row;
  }
  const pending=await direct("tg","frame_drawings");
  assert.equal(pending.lead_id,null);
  assert.equal(pending.metadata.routing,"pending");
  await assert.rejects(route(pending.id,"TX-1003"));
  await route(pending.id,"TX-1004");
  await assert.rejects(route(pending.id,"new"));
  await db.exec("update leads set archived_at=now() where public_id='TX-1005'");
  const repeat=await direct("em","frame_individual");
  assert.equal(repeat.metadata.routing,"repeat");
  assert.equal((await one("select utm_content from leads where id=$1",[repeat.lead_id])).utm_content,ad.utmContent);
  assert.equal((await stats()).leads,5);
  assert.equal((await route(repeat.id,"new")).code,"TX-1006");
  await assert.rejects(route(repeat.id,"new"));
  await db.exec("update leads set archived_at=now() where product_interest='Каркасні будинки'");
  const fresh=await direct("em","frame_community");
  assert.equal(fresh.metadata.routing,"new");
  assert.equal((await direct("tg","frame_individual")).lead_id,fresh.lead_id);
  assert.equal((await stats()).leads,7);
  assert.equal((await stats()).clients,1);
  assert.equal((await one("select count(*)::int n from lead_events where event_type='frame_contact_confirmed'")).n,6);
  console.log("PASS direct requests, retries, ambiguity, manual routing, split, archive and channel switch");
  async function product(account,sourceCta,options={},modular=false) {
    const details={...ad,kind:"glulam_direct",sourceCta,productInterest:attribution.glulamDirection,
      sourcePage:"/kleyeni-konstruktsii/",...options,retryId:randomUUID(),utmContent:sourceCta};
    const before=(await stats()).leads;
    const {ticket}=await (await submit(details)).json();
    assert(ticket);
    assert.equal((await (await submit(details)).json()).ticket,ticket);
    assert.equal((await stats()).leads,before);
    const link=new URL(attribution.buildLeelooEntryUrl({...details,...(modular ? {modularTicket:ticket,entryUrl:attribution.modularEntryUrl} :
      {glulamTicket:ticket,entryUrl:attribution.glulamEntryUrl})}));
    assert.equal(link.pathname,modular?"/vy1vvo":"/otxyt4");
    const data={account_id:account,connection_id:"local",person_id:"A",leadgentool_id:modular?"6b2ce1305e2b4d7ecc7701d2":"6b2ce0dab4497a00b80973fc",
      utm_marks:{utm_content:link.searchParams.get("utm_content")}};
    const event={type:"SUBSCRIBE",data};
    assert.equal(data.utm_marks.utm_content,(modular?"txmod_":"txglulam_")+ticket.slice(2));
    await deliver({type:"SUBSCRIBE",data:{...data,leadgentool_id:"6b200ea38542103b4aa2f647"}},500);
    await deliver({type:"SUBSCRIBE",data:{...data,leadgentool_id:"6b200ea38542103b4aa2f647",
      utm_marks:{utm_content:"txframe_"+ticket.slice(2)}}},500);
    const result=await deliver(event);
    assert.equal(result.clientId,first.clientId);
    assert.equal((await deliver(event)).duplicate,true);
    assert.equal((await deliver({...event,data:{...data,created_at:"retry"}})).leadId,result.leadId);
    assert.equal((await submit(details)).status,409);
    assert.equal(await one(watch),undefined);
    const row=await one("select * from lead_events where event_type=$2 and source_cta=$1 order by created_at desc limit 1",[sourceCta,modular?"modular_contact_confirmed":"glulam_contact_confirmed"]);
    assert.equal(row.lead_id,result.leadId);
    assert.equal(row.channel,account==="tg"?"telegram":"email");
    assert.equal(row.utm_content,sourceCta);
    assert.equal(row.metadata.personal_data_consent,options.hasConsent);
    return row;
  }
  const glFirst=await product("tg","glulam_mobile",{sourcePage:"/kleyeni-konstruktsii/dlya-genpidriadnykiv/"});
  assert.equal(glFirst.metadata.routing,"new");
  assert.notEqual(glFirst.lead_id,fresh.lead_id);
  const glQuiz=await product("em","standard_cta_send_data",{kind:undefined,sourcePage:"/",hasConsent:true,
    location:"Львів",name:"Test",scale:"100–300 м²",timeline:"тест"});
  assert.equal(glQuiz.lead_id,glFirst.lead_id);
  assert.equal(glQuiz.metadata.submitted_name,"Test");
  const split=await route(glQuiz.id,"new");
  assert.equal((await one("select location from leads where public_id=$1",[split.code])).location,"Львів");
  const glPending=await product("em","glulam_hero");
  assert.equal(glPending.metadata.routing,"pending");
  await assert.rejects(route(glPending.id,"TX-1007"));
  await route(glPending.id,split.code);
  await db.exec("update leads set archived_at=now() where product_interest='Клеєний брус і конструкції'");
  assert.equal((await product("tg","standard_cta_send_data",{kind:undefined,hasConsent:true})).metadata.routing,"new");
  assert.equal((await stats()).leads,10);
  assert.equal((await one("select count(*)::int n from lead_events where event_type='glulam_contact_confirmed'")).n,4);
  console.log("PASS glulam forms, original UTM, split with answers, matching direction, ambiguity, retries and archive");
  const modular = (account,cta,opts={}) => product(account,cta,{sourcePage:"/modulni-budynky/",
    kind:"modular_direct",productInterest:attribution.modularDirection,...opts},true);
  const model = {kind:undefined,sourcePage:"/modulni-budynky/proekty/skaut-50/",
    projectTitle:"forged",scale:"3–10",hasConsent:true};
  const firstModel=await modular("em","typical_project_estimate",model);
  assert.equal(firstModel.metadata.routing,"new");
  assert.equal(firstModel.metadata.project_slug,"skaut-50");
  assert.deepEqual(await one("select project_title,project_type,scale from leads where id=$1",[firstModel.lead_id]),
    {project_title:"Skaut 50",project_type:"Skaut 50",scale:"3–10"});
  assert.equal((await modular("tg","modular_mobile")).lead_id,firstModel.lead_id);
  const another=await modular("tg","typical_project_estimate",{...model,sourcePage:"/modulni-budynky/proekty/blok-ohorony/"});
  assert.equal(another.metadata.routing,"new");
  assert.notEqual(another.lead_id,firstModel.lead_id);
  const otherModel=await one("select public_id as code,project_title from leads where id=$1",[another.lead_id]);
  assert.equal(otherModel.project_title,"Блок охорони");
  const sameModel=await modular("tg","modular_header",{sourcePage:model.sourcePage});
  assert.equal(sameModel.metadata.routing,"repeat");
  assert.equal(sameModel.lead_id,firstModel.lead_id);
  const choice=await modular("em","modular_header",{sourcePage:"/modulni-budynky/dlya-zhk/"});
  assert.equal(choice.metadata.routing,"pending");
  await assert.rejects(route(choice.id,"TX-1010"));
  await route(choice.id,otherModel.code);
  await db.exec("update leads set archived_at=now() where product_interest='Модульні будинки'");
  const general=await modular("tg","standard_cta_send_data",{kind:undefined,hasConsent:true,sourcePage:"/"});
  assert.equal(general.metadata.routing,"new");
  assert.equal((await stats()).clients,1);
  assert.equal((await stats()).leads,13);
  assert.equal((await one("select count(*)::int n from lead_events where event_type='modular_contact_confirmed'")).n,6);
  console.log("PASS different modular models, same model across channels, manual assignment, general quiz and archive");
  await db.exec("update leads set archived_at=now() where product_interest='Каркасні будинки'");
  for (const [slug,model] of [["karkasno-panelnyi-budynok-77m","Каркасно-панельний будинок Сімейний 77 м²"],
      ["panelno-modulnyi-budynok-93m","Каркасний будинок 93 м²"]]) {
    const sourcePage="/proekty/"+slug+"/";
    const details={...frame,sourcePage,sourceCta:"typical_project_estimate",retryId:randomUUID(),scale:"3–10",projectTitle:"forged"};
    const {ticket}=await (await submit(details)).json();
    assert(ticket);
    const data={account_id:"em",connection_id:"local",person_id:"A",leadgentool_id:"6b200ea38542103b4aa2f647",
      utm_marks:{utm_content:"txframe_"+ticket.slice(2)}};
    const result=await deliver({type:"SUBSCRIBE",data});
    const entry=await one("select * from lead_events where source_page=$1 and lead_id=$2",[sourcePage,result.leadId]);
    assert.equal(entry.metadata.project_slug,slug);
    assert.equal(entry.metadata.project_category,"frame");
    assert.equal(entry.metadata.project_type,model);
    assert.equal(entry.metadata.scale,"3–10");
    assert.equal(entry.metadata.routing,"new");
    if(slug.includes("93m")){
      const lead=await one("select * from leads where id=$1",[result.leadId]);
      assert.equal(lead.project_type,model);
      assert.equal(lead.project_title,"Каркасно-панельний будинок Сімейний 93 м²");
      assert.equal(lead.scale,"3–10");
    }
  }
  console.log("PASS distinct frame leads for 77 and 93, canonical model names and quantity");
  async function generalContact(account,sourceCta,quiz=false){
    const details={...ad,sourcePage:sourceCta.startsWith("community_")?"/modulni-budynky/dlya-gromad/":sourceCta.startsWith("crew_")?"/rishennia/dlya-bryhad/":sourceCta.startsWith("factory_")?"/rishennia/dlya-zavodiv-ta-vyrobnytstv/":sourceCta.startsWith("builders_")?"/rishennia/dlya-budivelnykh-kompaniy/":quiz?"/":"/contacts/",sourceCta,retryId:randomUUID(),
      productInterest:"Інше",...(quiz?{hasConsent:true,location:"Київ"}:{kind:"general_direct"})};
    const emailOnly=attribution.generalEmailCtas.includes(sourceCta);
    const before=(await stats()).leads;
    const {ticket}=await (await submit(details)).json();
    assert(ticket);
    assert.equal((await stats()).leads,before);
    const url=new URL(attribution.buildLeelooEntryUrl({...details,generalTicket:ticket,
      entryUrl:emailOnly?attribution.emailProjectLeelooEntryUrl:attribution.leelooSiteEntryUrl}));
    const combinedId="6b154a15adaddbe301a688d3",mailId="6b216c3769841f0feb6bc394";
    const data={account_id:account,connection_id:"local",person_id:"A",leadgentool_id:emailOnly?mailId:combinedId,
      utm_marks:{utm_content:url.searchParams.get("utm_content")}};
    await deliver({type:"SUBSCRIBE",data:{...data,leadgentool_id:emailOnly?combinedId:mailId}},500);
    await deliver({type:"SUBSCRIBE",data:{...data,leadgentool_id:emailOnly?combinedId:mailId,
      utm_marks:{utm_content:(emailOnly?"txsite_":"txmail_")+ticket.slice(2)}}},500);
    if(emailOnly) await deliver({type:"SUBSCRIBE",data:{...data,account_id:"tg"}},500);
    const event={type:"SUBSCRIBE",data};
    const result=await deliver(event);
    assert.equal(result.clientId,first.clientId);
    assert.equal((await deliver(event)).duplicate,true);
    assert.equal((await deliver({type:"SUBSCRIBE",data:{...data,created_at:"retry"}})).leadId,result.leadId);
    const row=await one("select * from lead_events where event_type='general_contact_confirmed' and source_cta=$1 order by created_at desc limit 1",[sourceCta]);
    assert.equal(row.lead_id,result.leadId);
    assert.equal(row.utm_content,ad.utmContent);
    assert.equal(row.metadata.personal_data_consent,quiz?true:undefined);
    assert.equal(await one(watch),undefined);
    return row;
  }
  const undecided=await generalContact("em","contacts_email");
  assert.equal(undecided.metadata.routing,"pending");
  assert.equal(undecided.lead_id,null);
  await assert.rejects(route(undecided.id,"TX-1001"));
  await route(undecided.id,"TX-1014");
  await db.exec("update leads set archived_at=now()");
  const start=await generalContact("tg","contacts_channels");
  assert.equal(start.metadata.routing,"new");
  const lead=await one("select * from leads where id=$1",[start.lead_id]);
  assert.equal(lead.product_interest,"Інше");
  assert.equal(lead.product_interest_other,"Загальне звернення із сайту");
  assert.equal((await generalContact("em","contacts_email_button")).lead_id,start.lead_id);
  const builderSources=[...attribution.builderDirectCtas,"builders_quiz"];
  for (const cta of builderSources) {
    const row=await generalContact("em",cta,cta==="builders_quiz");
    assert.equal(row.source_page,"/rishennia/dlya-budivelnykh-kompaniy/");
    assert.equal(row.lead_id,start.lead_id);
  }
  const factorySources=[...attribution.factoryDirectCtas,"factory_quiz"];
  for (const cta of factorySources) {
    const row=await generalContact("em",cta,cta==="factory_quiz");
    assert.equal(row.source_page,"/rishennia/dlya-zavodiv-ta-vyrobnytstv/");
    assert.equal(row.lead_id,start.lead_id);
  }
  const crewSources=[...attribution.crewDirectCtas,"crew_quiz"];
  for (const cta of crewSources) {
    const row=await generalContact("em",cta,cta==="crew_quiz");
    assert.equal(row.source_page,"/rishennia/dlya-bryhad/");
    assert.equal(row.lead_id,start.lead_id);
  }
  const communitySources=[...attribution.communityDirectCtas,"community_quiz"];
  for (const cta of communitySources) {
    const row=await generalContact("em",cta,cta==="community_quiz");
    assert.equal(row.source_page,"/modulni-budynky/dlya-gromad/");
    assert.equal(row.lead_id,start.lead_id);
  }
  const anotherQuiz=await generalContact("em","standard_cta_send_data",true);
  assert.equal(anotherQuiz.lead_id,start.lead_id);
  const separate=await route(anotherQuiz.id,"new");
  assert.equal((await one("select location from leads where public_id=$1",[separate.code])).location,"Київ");
  assert.equal((await generalContact("tg","general_header")).metadata.routing,"pending");
  assert.equal((await one("select count(*)::int n from lead_events where event_type='general_contact_confirmed'")).n,5+builderSources.length+factorySources.length+crewSources.length+communitySources.length);
  console.log("PASS general quiz, direct Email, form isolation, retries, product assignment, archive and split");
  // Same returning person, new SUBSCRIBE tickets. No real API or credentials.
  await db.exec("update leads set archived_at=now()");
  env.NEXT_PUBLIC_TRUSS_PILOT="1";
  const beforeMatrix = (await stats()).leads;
  for (const [code, events] of [
    ["jto6ee", () => generalContact("tg","contacts_channels")],
    ["f5zldy", () => generalContact("em","contacts_email_button")],
    ["893ihl", async () => {
      await deliver(await prepare("em","truss_header"));
      return eventFor("truss_header");
    }],
    ["otxyt4", () => product("tg","glulam_production")],
    ["vy1vvo", () => modular("em","modular_header")],
    ["ag6c2b", () => direct("tg","frame_header")],
  ]) {
    const initial=await events();
    assert.equal(initial.metadata.routing,code==="f5zldy"?"repeat":"new",code);
    const again=await events();
    assert.equal(again.metadata.routing,"repeat",code);
    assert.equal(again.lead_id,initial.lead_id);
    assert.notEqual(again.id,initial.id);
    assert.equal(again.client_id,first.clientId);
  }
  assert.equal((await stats()).leads,beforeMatrix+5);
  const unidentified = await modular("tg","typical_project_estimate",model);
  assert.equal(unidentified.metadata.routing,"pending");
  assert.equal(unidentified.lead_id,null);
  await db.exec("update leads set archived_at=now() where product_interest='Модульні будинки'");
  const skaut25 = {...model,sourcePage:"/modulni-budynky/proekty/modulnyi-budynok-25m/",location:"Київ"};
  const scandi = {...model,sourcePage:"/modulni-budynky/proekty/modulnyi-budynok-70m-plus/"};
  const skautLead = await modular("tg","typical_project_estimate",skaut25);
  const scandiLead = await modular("em","typical_project_estimate",scandi);
  assert.equal(skautLead.metadata.routing,"new");
  assert.equal(scandiLead.metadata.routing,"new");
  assert.notEqual(skautLead.lead_id,scandiLead.lead_id);
  const same = await modular("em","typical_project_estimate",skaut25);
  assert.equal(same.lead_id,skautLead.lead_id);
  const changed = await modular("em","typical_project_estimate",{...skaut25,location:"Львів"});
  assert.equal(changed.metadata.routing,"pending");
  await route(changed.id,"new");
  assert.equal((await modular("tg","modular_mobile",{sourcePage:skaut25.sourcePage})).metadata.routing,"pending");
  console.log("PASS six LGT repeat routes, Skaut 25 vs Scandi 80, missing model, same model and location review");
  const crewPage = "/rishennia/dlya-bryhad/";
  const crewQuizEvent = await prepare("em", undefined, "Київ", crewPage, "crew_quiz");
  const crewResult = await deliver(crewQuizEvent);
  const crewRow = await eventFor("crew_quiz");
  assert.equal(crewRow.source_page, crewPage);
  assert.equal(crewRow.client_id, first.clientId);
  assert.equal(crewRow.lead_id, crewResult.leadId);
  assert.equal(crewRow.utm_content, ad.utmContent);
  assert.equal((await deliver(crewQuizEvent)).duplicate, true);
  console.log("PASS crew truss quiz source, attribution, client and duplicate suppression");
  const communityPage = "/modulni-budynky/dlya-gromad/";
  const communityQuizEvent = await prepare("em", undefined, "Київ", communityPage, "community_quiz");
  const communityResult = await deliver(communityQuizEvent);
  const communityRow = await eventFor("community_quiz");
  assert.equal(communityRow.source_page, communityPage);
  assert.equal(communityRow.client_id, first.clientId);
  assert.equal(communityRow.lead_id, communityResult.leadId);
  assert.equal(communityRow.utm_content, ad.utmContent);
  assert.equal((await deliver(communityQuizEvent)).duplicate, true);
  console.log("PASS community truss quiz source, attribution, client and duplicate suppression");
} finally {
  await db.close();
}
