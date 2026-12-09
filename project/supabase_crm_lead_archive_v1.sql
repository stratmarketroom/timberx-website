begin;

alter table leads
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by text;

create index if not exists leads_active_created_at_idx
  on leads (created_at desc)
  where archived_at is null;

create index if not exists leads_archived_at_idx
  on leads (archived_at desc)
  where archived_at is not null;

commit;
