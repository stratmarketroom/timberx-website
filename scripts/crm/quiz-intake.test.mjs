import { testQuizFlow } from "./quiz-flow.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const sql = readFileSync(new URL("./quiz-intake.sql", import.meta.url), "utf8");
const one = async (q, args=[]) => (await db.query(q,args)).rows[0];
await db.exec(readFileSync(new URL("./fixtures/quiz-schema.sql", import.meta.url), "utf8"));
await db.exec(`
insert into clients(public_id) values ('old-client');
insert into leads(public_id,client_id) select 'TX-'||i,id from clients cross join generate_series(1001,2150)i;
insert into leads(public_id,client_id) select 'TX-legacy',id from clients;
update leads set status='won',product_interest='Інше',product_interest_other='Synthetic' where public_id='TX-1008';
insert into leeloo_communication_channels(client_id,account_id,person_id,communication_channel_id,is_primary)
  select id,'tg','A','local',true from clients;
`);
const snapshot = () => one("select md5(string_agg(to_jsonb(l)::text,',' order by public_id)) digest from leads l");
const before = await snapshot();
await db.exec(sql);
assert.deepEqual(await snapshot(),before);
for (const role of ["anon","authenticated"]) {
  await db.exec("set role "+role);
  await assert.rejects(one("select tx_next_number()"),/permission denied/);
  await assert.rejects(one("select tx_prepare(gen_random_uuid(),'{}')"),/permission denied/);
  await assert.rejects(one("select tx_confirm(gen_random_uuid(),'a','b','email',null,null)"),/permission denied/);
  await assert.rejects(one("select * from quiz_attempts"),/permission denied/);
}
await db.exec("set role service_role");
const data = {productInterest:"Покрівельні ферми з МЗП",hasConsent:true,utmSource:"test",utmContent:"original ad",landingPage:"/first",sourcePage:"/second"};
const prepare = async (key,details=data) => (await one("select tx_prepare($1,$2) ticket",[key,details])).ticket;
const confirm = async (ticket,account="tg",person="A",channel="telegram",email=null) =>
  (await one("select tx_confirm($1,$2,$3,$4,null,$5) code",[ticket.slice(2),account,person,channel,email])).code;
const key = crypto.randomUUID();
const ticket = await prepare(key);
assert.equal(await prepare(key),ticket);
assert.equal(await prepare(key,{...data,name:"changed"}),null);
await assert.rejects(prepare(crypto.randomUUID(),{...data,hasConsent:false}),/Invalid quiz/);
assert.deepEqual(await snapshot(),before);
assert.equal((await one("select count(*)::int n from clients")).n,1);
const receipt = await confirm(ticket);
assert.match(receipt,/^DIRECT:.{36}:.{36}$/);
assert.equal((await one("select public_id from leads where id=$1",[receipt.split(":")[2]])).public_id,"TX-2151");
assert.equal(await confirm(ticket),receipt);
assert.equal(await prepare(key),null);
await assert.rejects(confirm(ticket,"other","B"),/already used/);
const second = await prepare(crypto.randomUUID());
assert.equal(await confirm(second,"em","A","email","EXAMPLE@example.test"),receipt);
assert.equal(await confirm(await prepare(crypto.randomUUID())),receipt);
assert.equal((await one("select count(*)::int n from clients")).n,1);
assert.equal((await one("select count(*)::int n from lead_events")).n,3);
assert.equal((await one("select count(*)::int n from leads where landing_page='/first' and source_page='/second' and utm_source='test'")).n,1);
assert.equal((await one("select count(*)::int n from leads where utm_content='original ad' and product_interest='Покрівельні ферми з МЗП'")).n,1);
assert.equal((await one("select count(*)::int n from lead_events where utm_content='original ad'")).n,3);
assert.equal((await one("select count(*)::int n from leads where public_id='TX-1008' and status='won' and product_interest='Інше'")).n,1);
assert.equal((await one("select count(*)::int n from lead_events e join leads l on l.id=e.lead_id where l.public_id='TX-1008'")).n,0);
await assert.rejects(confirm("Q-"+crypto.randomUUID()),/no rows/);
const third = await prepare(crypto.randomUUID());
await assert.rejects(confirm(third,"tg","B"),/Conflicting owners/);
await assert.rejects(confirm(third,"em2","B","email"),/Incomplete channel/);
await db.exec("update quiz_attempts set created_at=now()-interval '25 hours' where lead_id is null");
await assert.rejects(confirm(third),/Expired ticket/);
await db.exec("reset role");
await db.exec(sql);
assert.equal((await one("select tx_next_number() code")).code,"TX-2152");
await db.exec("update leads set archived_at=now() where public_id='TX-2151'");
await db.exec("set role service_role");
await testQuizFlow(one);
const fresh = await prepare(crypto.randomUUID());
const freshReceipt = await confirm(fresh,"new-em","new-person","email","New@Example.test");
assert.equal((await one("select public_id from leads where id=$1",[freshReceipt.split(":")[2]])).public_id,"TX-2154");
assert.equal((await one("select count(*)::int n from clients")).n,2);
assert.equal((await one("select count(*)::int n from client_contacts where contact_value='new@example.test' and is_primary")).n,1);
const conflict = await prepare(crypto.randomUUID());
await assert.rejects(confirm(conflict,"em","A","email","new@example.test"),/Conflicting owners/);
await db.exec(`
insert into clients(public_id,merged_into_client_id) select 'merged',id from clients where public_id='old-client';
insert into client_contacts(client_id,contact_type,contact_value,hidden_at)
  select id,'email','hidden@example.test',now() from clients where public_id='old-client';
insert into client_contacts(client_id,contact_type,contact_value)
  select id,'email','merged@example.test' from clients where public_id='merged';
`);
const previous = await snapshot();
for (const label of ["hidden","merged"]) {
  const token = await prepare(crypto.randomUUID());
  await assert.rejects(confirm(token,label,label,"email",label+"@example.test"),/Inactive contact|Merged client/);
}
assert.deepEqual(await snapshot(),previous);
assert.equal((await one("select count(*)::int n from leeloo_communication_channels where account_id in ('hidden','merged')")).n,0);
console.log("PASS new email, existing owner conflict, hidden address and merged client");
await db.exec("insert into leads(public_id,client_id) select 'TX-2155',id from clients where public_id='old-client'");
assert.equal((await one("select tx_next_number() code")).code,"TX-2156");
const direct = {kind:"frame_direct",sourceCta:"frame_community",sourcePage:"/karkasno-panelni-budynky/",
  productInterest:"Каркасні будинки"};
for (const invalid of [{sourceCta:"bad"},{hasConsent:true},{confirmedEvent:crypto.randomUUID()}]) {
  await assert.rejects(prepare(crypto.randomUUID(),{...direct,...invalid}),/Invalid quiz/);
}
const submitDirect = async (account,channel,mail) => {
  const key = await prepare(crypto.randomUUID(),direct);
  return (await one("select tx_confirm_routed('ag6c2b',$1,$2,'new-frame-person',$3,null,$4) code",
    [key.slice(2),account,channel,mail])).code;
};
const freshFrame = await submitDirect("frame-email","email","new-frame@example.test");
assert.match(freshFrame,/^DIRECT:.{36}:.{36}$/);
assert.equal(await submitDirect("frame-tg","telegram",null),freshFrame);
assert.equal((await one("select count(*)::int n from leads where client_id=$1",[freshFrame.split(":")[1]])).n,1);
console.log("PASS new frame contact across both channels and invalid direct payloads");
await db.close();
console.log("PASS quiz preparation, consent, retries, attribution, 3 requests/1 client, conflicts, expiry, grants, numbering and rerun");
