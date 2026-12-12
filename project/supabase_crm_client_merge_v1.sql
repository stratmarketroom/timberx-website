begin;

alter table public.clients
  add column if not exists merged_into_client_id uuid references public.clients(id) on delete restrict,
  add column if not exists merged_at timestamptz,
  add column if not exists merged_by text;

alter table public.clients
  drop constraint if exists clients_not_merged_into_self;

alter table public.clients
  add constraint clients_not_merged_into_self
  check (merged_into_client_id is null or merged_into_client_id <> id);

create index if not exists idx_clients_active
  on public.clients (created_at desc)
  where merged_into_client_id is null;

create table if not exists public.client_merge_audit (
  id uuid primary key default gen_random_uuid(),
  target_client_id uuid not null references public.clients(id) on delete restrict,
  source_client_id uuid not null references public.clients(id) on delete restrict,
  actor text not null,
  target_snapshot jsonb not null,
  source_snapshot jsonb not null,
  moved_counts jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_client_merge_audit_created_at
  on public.client_merge_audit (created_at desc);

alter table public.client_merge_audit enable row level security;

revoke all on public.client_merge_audit from public, anon, authenticated;
grant select, insert on public.client_merge_audit to service_role;

create or replace function public.timberx_merge_clients(
  p_target_client_id uuid,
  p_source_client_id uuid,
  p_actor text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.clients%rowtype;
  v_source public.clients%rowtype;
  v_target_snapshot jsonb;
  v_source_snapshot jsonb;
  v_counts jsonb;
begin
  if p_target_client_id is null or p_source_client_id is null then
    raise exception 'Both client ids are required';
  end if;

  if p_target_client_id = p_source_client_id then
    raise exception 'Clients must be different';
  end if;

  if nullif(btrim(coalesce(p_actor, '')), '') is null then
    raise exception 'Actor is required';
  end if;

  perform 1
  from public.clients
  where id in (p_target_client_id, p_source_client_id)
  order by id
  for update;

  select * into v_target
  from public.clients
  where id = p_target_client_id;

  if not found then
    raise exception 'Target client not found';
  end if;

  select * into v_source
  from public.clients
  where id = p_source_client_id;

  if not found then
    raise exception 'Source client not found';
  end if;

  if v_target.merged_into_client_id is not null then
    raise exception 'Target client is already merged';
  end if;

  if v_source.merged_into_client_id is not null then
    raise exception 'Source client is already merged';
  end if;

  if exists (
    select 1
    from public.leeloo_communication_channels source_channel
    join public.leeloo_communication_channels target_channel
      on target_channel.client_id = p_target_client_id
     and source_channel.client_id = p_source_client_id
     and coalesce(target_channel.channel_type, '') = coalesce(source_channel.channel_type, '')
     and target_channel.account_id <> source_channel.account_id
  ) then
    raise exception 'Clients have different Leeloo chats for the same channel';
  end if;

  v_target_snapshot := to_jsonb(v_target) || jsonb_build_object(
    'contacts', coalesce((select jsonb_agg(to_jsonb(row_data)) from public.client_contacts row_data where row_data.client_id = p_target_client_id), '[]'::jsonb),
    'leads', coalesce((select jsonb_agg(to_jsonb(row_data)) from public.leads row_data where row_data.client_id = p_target_client_id), '[]'::jsonb),
    'channels', coalesce((select jsonb_agg(to_jsonb(row_data)) from public.leeloo_communication_channels row_data where row_data.client_id = p_target_client_id), '[]'::jsonb)
  );

  v_source_snapshot := to_jsonb(v_source) || jsonb_build_object(
    'contacts', coalesce((select jsonb_agg(to_jsonb(row_data)) from public.client_contacts row_data where row_data.client_id = p_source_client_id), '[]'::jsonb),
    'leads', coalesce((select jsonb_agg(to_jsonb(row_data)) from public.leads row_data where row_data.client_id = p_source_client_id), '[]'::jsonb),
    'channels', coalesce((select jsonb_agg(to_jsonb(row_data)) from public.leeloo_communication_channels row_data where row_data.client_id = p_source_client_id), '[]'::jsonb)
  );

  v_counts := jsonb_build_object(
    'leads', (select count(*) from public.leads where client_id = p_source_client_id),
    'contacts', (select count(*) from public.client_contacts where client_id = p_source_client_id),
    'channels', (select count(*) from public.leeloo_communication_channels where client_id = p_source_client_id),
    'events', (select count(*) from public.lead_events where client_id = p_source_client_id),
    'messages', (select count(*) from public.leeloo_chat_messages where client_id = p_source_client_id),
    'deal_links', (select count(*) from public.leeloo_deal_links where client_id = p_source_client_id),
    'files', (select count(*) from public.lead_files where client_id = p_source_client_id),
    'file_shares', (select count(*) from public.lead_file_shares where client_id = p_source_client_id),
    'file_deliveries', (select count(*) from public.lead_file_deliveries where client_id = p_source_client_id),
    'webhooks', (select count(*) from public.integration_webhook_events where client_id = p_source_client_id),
    'outbox', (select count(*) from public.integration_outbox where client_id = p_source_client_id),
    'leeloo_contexts', (select count(*) from public.leeloo_client_contexts where client_id = p_source_client_id)
  );

  delete from public.client_contacts source_contact
  using public.client_contacts target_contact
  where source_contact.client_id = p_source_client_id
    and target_contact.client_id = p_target_client_id
    and source_contact.contact_type = target_contact.contact_type
    and case
      when source_contact.contact_type = 'phone'
        then regexp_replace(source_contact.contact_value, '\D', '', 'g') = regexp_replace(target_contact.contact_value, '\D', '', 'g')
      when source_contact.contact_type = 'email'
        then lower(btrim(source_contact.contact_value)) = lower(btrim(target_contact.contact_value))
      else lower(regexp_replace(btrim(source_contact.contact_value), '^@', '')) = lower(regexp_replace(btrim(target_contact.contact_value), '^@', ''))
    end;

  update public.client_contacts set client_id = p_target_client_id where client_id = p_source_client_id;

  delete from public.leeloo_communication_channels source_channel
  using public.leeloo_communication_channels target_channel
  where source_channel.client_id = p_source_client_id
    and target_channel.client_id = p_target_client_id
    and source_channel.account_id = target_channel.account_id;

  update public.leeloo_communication_channels set client_id = p_target_client_id where client_id = p_source_client_id;

  delete from public.leeloo_client_contexts source_context
  using public.leeloo_client_contexts target_context
  where source_context.client_id = p_source_client_id
    and target_context.client_id = p_target_client_id
    and source_context.person_id = target_context.person_id;

  update public.leeloo_client_contexts set client_id = p_target_client_id where client_id = p_source_client_id;

  insert into public.lead_events (client_id, lead_id, event_type, channel, source_cta, metadata)
  select
    p_target_client_id,
    id,
    'client_merged',
    'admin',
    'admin_client_merge',
    jsonb_build_object(
      'source_client_id', p_source_client_id,
      'target_client_id', p_target_client_id,
      'actor', btrim(p_actor)
    )
  from public.leads
  where client_id = p_source_client_id;

  update public.leads set client_id = p_target_client_id where client_id = p_source_client_id;
  update public.lead_events set client_id = p_target_client_id where client_id = p_source_client_id;
  update public.leeloo_chat_messages set client_id = p_target_client_id where client_id = p_source_client_id;
  update public.leeloo_deal_links set client_id = p_target_client_id where client_id = p_source_client_id;
  update public.lead_file_shares set client_id = p_target_client_id where client_id = p_source_client_id;
  update public.integration_outbox set client_id = p_target_client_id where client_id = p_source_client_id;
  update public.integration_webhook_events set client_id = p_target_client_id where client_id = p_source_client_id;
  update public.lead_files set client_id = p_target_client_id where client_id = p_source_client_id;
  update public.lead_file_deliveries set client_id = p_target_client_id where client_id = p_source_client_id;

  update public.clients
  set merged_into_client_id = p_target_client_id,
      merged_at = now(),
      merged_by = btrim(p_actor)
  where id = p_source_client_id;

  insert into public.client_merge_audit (
    target_client_id,
    source_client_id,
    actor,
    target_snapshot,
    source_snapshot,
    moved_counts
  ) values (
    p_target_client_id,
    p_source_client_id,
    btrim(p_actor),
    v_target_snapshot,
    v_source_snapshot,
    v_counts
  );

  return jsonb_build_object(
    'ok', true,
    'target_client_id', p_target_client_id,
    'target_client_public_id', v_target.public_id,
    'source_client_id', p_source_client_id,
    'source_client_public_id', v_source.public_id,
    'moved_counts', v_counts
  );
end;
$$;

revoke all on function public.timberx_merge_clients(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.timberx_merge_clients(uuid, uuid, text) to service_role;

commit;
