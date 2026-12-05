-- TimberX confirmed document delivery through Leeloo v1

create table if not exists lead_file_deliveries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  file_id uuid not null references lead_files(id) on delete cascade,
  share_id uuid not null unique references lead_file_shares(id) on delete cascade,
  provider text not null default 'leeloo' check (provider = 'leeloo'),
  account_id text not null,
  message_text text not null,
  idempotency_key text not null unique,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempt_count integer not null default 1 check (attempt_count > 0),
  last_error text,
  sent_at timestamptz,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lead_file_deliveries_lead_id
on lead_file_deliveries (lead_id, created_at desc);

drop trigger if exists set_lead_file_deliveries_updated_at on lead_file_deliveries;
create trigger set_lead_file_deliveries_updated_at
before update on lead_file_deliveries
for each row execute function set_updated_at();

alter table lead_file_deliveries enable row level security;

grant select, insert, update, delete on table lead_file_deliveries to service_role;

-- No anon/authenticated policies. Only authenticated CRM server actions use it.
