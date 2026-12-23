// Local test only. Install @electric-sql/pglite@0.3.14 in an isolated test directory with these SQL files.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
export async function migrate() {
  await db.exec(
    `alter table leads add column status text default 'won',add column updated_at timestamptz default '2026-12-21T11:00:00Z',add column won_amount numeric,add column won_currency text,add column priority text default 'warm',add column assigned_to uuid,add column assigned_at timestamptz,add column project_title text,add column location text,add column scale text,add column timeline text,add column product_interest text,add column product_interest_other text,add column project_type text;`,
  );
  await db.exec(
    readFileSync(new URL("./list-actions.sql", import.meta.url), "utf8"),
  );
}
export const action = async (p_data, p_actor = "Віктор", code = "TX-1008") =>
  (
    await query("select public.crm_list_action($1,$2,$3) as result", [
      code,
      p_actor,
      p_data,
    ])
  )[0].result;
const db = new PGlite();
const query = async (sql, args = []) => (await db.query(sql, args)).rows;
const uuid = (i) => "00000000-0000-4000-8000-" + String(i).padStart(12, "0");
const save = (code, data) =>
  query("select public.save_lead_work($1,'Віктор',$2)", [code, data]);
try {
  await db.exec(`create role anon;create role authenticated;create role service_role;
create table leads(id uuid primary key,public_id text unique,client_id uuid, archived_at timestamptz);
create table lead_events(id uuid primary key default gen_random_uuid(),lead_id uuid,client_id uuid,channel text,event_type text,source_cta text,metadata jsonb,created_at timestamptz default now());`);
  await db.exec(readFileSync(new URL("./stage3.sql", import.meta.url), "utf8"));
  await query(
    "insert into leads(id,public_id,client_id) values($1,'TX-1008',$2)",
    [uuid(1), uuid(10)],
  );
  await migrate();
  const client = uuid(10),
    version = "2026-12-21T11:00:00Z",
    code = "TX-1008";
  const base = { client, op: "close", version, patch: { status: "lost" } };
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    await assert.rejects(action(base), { code: "42501" });
    await db.exec("reset role");
  }
  await save(code, {
    op: "create",
    title: "Перевірка",
    owner: "Віктор",
    due: "2027-01-21T12:00",
  });
  const [task] = await query(
    "select * from lead_work_history where kind='create' order by created_at desc limit 1",
  );
  await db.exec("set role service_role");
  const finish = { op: "finish", client, version: task.id, task: task.task_id };
  const result = await action(finish);
  await assert.rejects(action(finish), { code: "40001" });
  const undo = { ...finish, op: "undo", version: result.version };
  await assert.rejects(action(undo, "Інший"), { code: "40001" });
  const edited = await action(undo);
  await assert.rejects(action(undo), { code: "40001" });
  await assert.rejects(action(base));
  await assert.rejects(action({ ...base, reason: "demo", finish: [task.id] }), {
    code: "40001",
  });
  await db.exec("reset role");
  const open = async () =>
    await query(
      "select * from (select distinct on(task_id) id,kind from lead_work_history where lead_id=$1 and task_id is not null order by task_id,created_at desc,id desc) a where kind<>'finish'",
      [uuid(1)],
    );
  const active = await open();
  assert(active.some((x) => x.id === edited.version));
  await action({ ...base, reason: "demo", finish: active.map((x) => x.id) });
  assert.equal((await open()).length, 0);
  const [l] = await query(
    "select to_char(updated_at at time zone 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') stamp,status from leads where id=$1",
    [uuid(1)],
  );
  assert.equal(l.status, "lost");
  assert.equal(
    (
      await query(
        "select metadata->>'note' note from lead_events where event_type='lead_updated'",
      )
    )[0].note,
    "demo",
  );
  await assert.rejects(
    action({
      ...base,
      patch: { status: "won", won_amount: 100, won_currency: "EUR" },
    }),
    { code: "40001" },
  );
  await assert.rejects(
    action({
      ...base,
      version: l.stamp,
      patch: { status: "won", won_amount: 0, won_currency: "EUR" },
    }),
  );
  await action({
    ...base,
    version: l.stamp,
    patch: { status: "won", won_amount: 100, won_currency: "EUR" },
  });
  assert.equal(
    (await query("select won_currency from leads where id=$1", [uuid(1)]))[0]
      .won_currency,
    "EUR",
  );
  console.log(
    "PASS roles, finish, undo, concurrent edits, atomic close, reason, amount and currency",
  );
} finally {
  await db.close();
}
