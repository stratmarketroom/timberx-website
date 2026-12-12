begin;

create table if not exists leeloo_deal_links (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  person_id text not null,
  deal_id text not null,
  sales_plan_id text not null,
  status_id text not null,
  value numeric,
  currency text,
  crm_state_hash text,
  last_source text not null default 'matched'
    check (last_source in ('matched', 'crm', 'leeloo')),
  last_crm_pushed_at timestamptz,
  last_leeloo_seen_at timestamptz,
  last_reverse_sync_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lead_id),
  unique (deal_id)
);

create index if not exists idx_leeloo_deal_links_client_id
on leeloo_deal_links (client_id, updated_at desc);

create index if not exists idx_leeloo_deal_links_person_id
on leeloo_deal_links (person_id, updated_at desc);

create table if not exists leeloo_client_contexts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  person_id text not null,
  signature text not null,
  rendered_context text not null,
  last_comment_id text,
  last_pushed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, person_id)
);

create index if not exists idx_leeloo_client_contexts_person_id
on leeloo_client_contexts (person_id, updated_at desc);

create trigger set_leeloo_deal_links_updated_at
before update on leeloo_deal_links
for each row execute function set_updated_at();

create trigger set_leeloo_client_contexts_updated_at
before update on leeloo_client_contexts
for each row execute function set_updated_at();

alter table leeloo_deal_links enable row level security;
alter table leeloo_client_contexts enable row level security;

grant select, insert, update, delete on table
  leeloo_deal_links,
  leeloo_client_contexts
to service_role;

commit;
