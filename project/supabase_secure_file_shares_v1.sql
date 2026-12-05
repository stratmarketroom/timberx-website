-- TimberX secure client document links v1
-- Files stay private in Supabase Storage. The public route validates a random
-- token and returns a short-lived signed Storage URL only while access is valid.

create table if not exists lead_file_shares (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  file_id uuid not null references lead_files(id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  open_count integer not null default 0 check (open_count >= 0),
  last_opened_at timestamptz,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at > created_at)
);

create table if not exists lead_file_share_events (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references lead_file_shares(id) on delete cascade,
  event_type text not null check (
    event_type in ('opened', 'blocked_expired', 'blocked_revoked', 'blocked_missing_file')
  ),
  created_at timestamptz not null default now()
);

create index if not exists idx_lead_file_shares_lead_id
on lead_file_shares (lead_id, created_at desc);

create index if not exists idx_lead_file_shares_file_id
on lead_file_shares (file_id, created_at desc);

create index if not exists idx_lead_file_shares_active
on lead_file_shares (expires_at)
where revoked_at is null;

create index if not exists idx_lead_file_share_events_share_id
on lead_file_share_events (share_id, created_at desc);

drop trigger if exists set_lead_file_shares_updated_at on lead_file_shares;
create trigger set_lead_file_shares_updated_at
before update on lead_file_shares
for each row execute function set_updated_at();

alter table lead_file_shares enable row level security;
alter table lead_file_share_events enable row level security;

grant select, insert, update, delete on table
  lead_file_shares,
  lead_file_share_events
to service_role;

-- No anon/authenticated policies on purpose. The public route validates the
-- token server-side with the service role.
