-- Local review only. Install after stage6.sql. No historical rows are rewritten.
begin;
alter table public.leeloo_chat_messages add column crm_read_at timestamptz;
create function public.crm_chat_action(p_code text,p_actor text,p_op text,p_account text,p_ids text[])
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare
 l public.leads%rowtype;
 n integer;
begin
 select * into strict l from public.leads where public_id=p_code and archived_at is null for update;
 if coalesce(cardinality(p_ids),0) not between 1 and 500 or nullif(btrim(p_account),'') is null
 or nullif(btrim(p_actor),'') is null then raise exception 'invalid request'; end if;
 perform 1 from public.leeloo_communication_channels where client_id=l.client_id and account_id=p_account for share;
 if not found then raise exception 'channel mismatch'; end if;
 if p_op='assign' and cardinality(p_ids)=1 then
   update public.leeloo_chat_messages m set lead_id=l.id
   where m.client_id=l.client_id and m.account_id=p_account and m.external_message_id=any(p_ids)
   and direction='incoming' and lead_id is null;
   if not found then raise exception 'already assigned or unavailable' using errcode='40001'; end if;
   insert into public.lead_events(client_id,lead_id,channel,event_type,source_cta,metadata)
   values(l.client_id,l.id,'admin','chat_assigned','admin_panel',jsonb_build_object('actor',p_actor,'account_id',p_account,'external_message_id',p_ids[1]));
 elsif p_op='read' then
   update public.leeloo_chat_messages m set crm_read_at=coalesce(crm_read_at,clock_timestamp())
   where m.client_id=l.client_id and m.account_id=p_account and m.external_message_id=any(p_ids) and direction='incoming';
   get diagnostics n = row_count;
   if n<>cardinality(p_ids) then raise exception 'messages changed' using errcode='40001'; end if;
 else raise exception 'unsupported action'; end if;
end $$;
revoke all on function public.crm_chat_action(text,text,text,text,text[]) from public,anon,authenticated;
grant execute on function public.crm_chat_action(text,text,text,text,text[]) to service_role;
commit;
