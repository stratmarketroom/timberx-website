begin;

create or replace function public.timberx_merge_clients_v2(
  p_target_client_id uuid,
  p_source_client_id uuid,
  p_actor text,
  p_archive_lead_ids uuid[] default '{}'::uuid[]
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_archive_lead_ids uuid[];
  v_active_lead_count integer;
  v_result jsonb;
  v_changed_at timestamptz := now();
begin
  select coalesce(array_agg(distinct selected.id), '{}'::uuid[])
  into v_archive_lead_ids
  from unnest(coalesce(p_archive_lead_ids, '{}'::uuid[])) as selected(id);

  if exists (
    select 1
    from unnest(v_archive_lead_ids) as selected(id)
    left join public.leads lead on lead.id = selected.id
    where lead.id is null
       or lead.client_id not in (p_target_client_id, p_source_client_id)
       or lead.archived_at is not null
  ) then
    raise exception 'Archive lead selection is invalid';
  end if;

  if exists (
    select 1
    from public.leads
    where id = any(v_archive_lead_ids)
      and status = 'won'
  ) then
    raise exception 'Won lead cannot be archived as duplicate';
  end if;

  select count(*)
  into v_active_lead_count
  from public.leads
  where client_id in (p_target_client_id, p_source_client_id)
    and archived_at is null;

  if cardinality(v_archive_lead_ids) >= v_active_lead_count and v_active_lead_count > 0 then
    raise exception 'At least one active lead must remain';
  end if;

  v_result := public.timberx_merge_clients(
    p_target_client_id,
    p_source_client_id,
    p_actor
  );

  insert into public.lead_events (
    client_id,
    lead_id,
    event_type,
    channel,
    source_cta,
    metadata
  )
  select
    lead.client_id,
    lead.id,
    'lead_archived',
    'admin',
    'admin_client_merge',
    jsonb_build_object(
      'archived', true,
      'actor', btrim(p_actor),
      'changed_at', v_changed_at,
      'reason', 'duplicate',
      'note', 'Архівовано під час об’єднання дублікатів клієнта',
      'status_before', lead.status,
      'status_after', 'lost',
      'client_merge', true,
      'target_client_id', p_target_client_id,
      'source_client_id', p_source_client_id
    )
  from public.leads lead
  where lead.id = any(v_archive_lead_ids);

  update public.leads
  set archived_at = v_changed_at,
      archived_by = btrim(p_actor),
      archive_reason = 'duplicate',
      archive_note = 'Архівовано під час об’єднання дублікатів клієнта',
      status = 'lost'
  where id = any(v_archive_lead_ids);

  return v_result || jsonb_build_object(
    'archived_duplicate_lead_ids', to_jsonb(v_archive_lead_ids),
    'archived_duplicate_lead_count', cardinality(v_archive_lead_ids)
  );
end;
$$;

revoke all on function public.timberx_merge_clients_v2(uuid, uuid, text, uuid[]) from public, anon, authenticated;
grant execute on function public.timberx_merge_clients_v2(uuid, uuid, text, uuid[]) to service_role;

commit;
