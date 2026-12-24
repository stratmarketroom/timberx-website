begin;
create function public.crm_link_chat(p_code text, p_client uuid, p_actor text, p_chat jsonb)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare
  l public.leads%rowtype;
  a text := nullif(btrim(p_chat->>'account'),'');
  p text := nullif(btrim(p_chat->>'person'),'');
begin
  if a is null or p is null or nullif(btrim(p_actor),'') is null or
     nullif(btrim(p_chat->>'channel'),'') is null then raise exception 'invalid request'; end if;
  select * into strict l from public.leads where public_id=p_code and client_id=p_client
    and archived_at is null for update;
  -- Serialize the ownership check and insert even for different accounts of one person.
  lock table public.leeloo_communication_channels in share row exclusive mode nowait;
  if exists(select from public.leeloo_communication_channels
    where (account_id=a or person_id=p) and
      (client_id is distinct from p_client or person_id is distinct from p)) then
    return 'conflict';
  end if;
  if exists(select from public.leeloo_communication_channels where account_id=a) then
    return 'existing';
  end if;
  insert into public.leeloo_communication_channels
    (client_id,account_id,person_id,communication_channel_id,channel_type,display_name,is_primary)
  values(p_client,a,p,coalesce(nullif(p_chat->>'connection',''),a),p_chat->>'channel',p_chat->>'name',
    not exists(select from public.leeloo_communication_channels where client_id=p_client and is_primary));
  insert into public.lead_events(client_id,lead_id,channel,event_type,source_cta,metadata)
  values(p_client,l.id,'admin','leeloo_chat_linked','admin_panel',
    jsonb_build_object('actor',p_actor,'leeloo_account_id',a,'leeloo_person_id',p));
  return 'linked';
end $$;
revoke all on function public.crm_link_chat(text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.crm_link_chat(text,uuid,text,jsonb) to service_role;
commit;
