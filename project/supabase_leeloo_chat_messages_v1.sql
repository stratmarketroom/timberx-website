begin;

create table if not exists leeloo_chat_messages (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id),
  lead_id uuid not null references leads(id),
  account_id text not null,
  person_id text not null,
  external_message_id text not null,
  direction text not null check (direction in ('incoming', 'outgoing')),
  message_type text not null,
  text text,
  is_read boolean,
  message_created_at timestamptz not null,
  message_updated_at timestamptz,
  raw_payload jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, external_message_id)
);

create index if not exists idx_leeloo_chat_messages_lead_time
on leeloo_chat_messages (lead_id, message_created_at desc);

create index if not exists idx_leeloo_chat_messages_client_time
on leeloo_chat_messages (client_id, message_created_at desc);

create trigger set_leeloo_chat_messages_updated_at
before update on leeloo_chat_messages
for each row execute function set_updated_at();

alter table leeloo_chat_messages enable row level security;

grant select, insert, update on table leeloo_chat_messages to service_role;

commit;
