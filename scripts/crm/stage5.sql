-- Review only. Apply after the contacts schema and validation against a restored copy.
begin;
create table public.crm_message_attempts (
 id uuid primary key, lead_id uuid not null references public.leads(id),
 client_id uuid not null references public.clients(id), actor text not null,
 proposal boolean not null, targets jsonb not null, results jsonb not null default '{}',
 created_at timestamptz not null default clock_timestamp(), completed_at timestamptz
);
alter table public.crm_message_attempts enable row level security;
revoke all on public.crm_message_attempts from public,anon,authenticated,service_role;
-- Prevent simultaneous writes of custom letter fields for one client.
create unique index crm_message_inflight on public.crm_message_attempts(client_id) where completed_at is null;

create function public.crm_message_attempt(p_id uuid,p_code text,p_actor text,p_data jsonb)
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare
 l public.leads%rowtype;
 a public.crm_message_attempts%rowtype;
 pack jsonb:=p_data->'pack';
 targets jsonb:=p_data->'targets';
 dest text:=p_data->>'destination';
 outcome text:=p_data->>'outcome';
 details jsonb:=p_data->'details';
 has_proposal boolean:=false;
 amount bigint;
 n integer;
begin
 select * into strict l from public.leads where public_id=p_code for update;
 if p_data->>'op'='begin' then
   if l.archived_at is not null or l.client_id is distinct from (p_data->>'client')::uuid
     or l.id is distinct from (p_data->>'lead')::uuid or jsonb_typeof(targets) is distinct from 'array'
     or jsonb_array_length(targets)=0 or jsonb_array_length(targets)<>(select count(distinct value) from jsonb_array_elements_text(targets))
     then raise exception 'invalid attempt'; end if;
   if pack is not null then
     if jsonb_typeof(pack->'files') is distinct from 'array' or coalesce(pack->>'token','') !~ '^[A-Za-z0-9_-]{24}$'
       or not coalesce((pack->>'expiresAt')::timestamptz between now() and now()+interval '30 days 1 minute',false)
       then raise exception 'bad bundle'; end if;
     perform 1 from public.lead_files where id in (select (x->>'id')::uuid from jsonb_array_elements(pack->'files') x) for update;
     select count(*),sum(file_size),bool_or(file_category='proposal') into n,amount,has_proposal
     from public.lead_files f where client_id=l.client_id and (lead_id=l.id or lead_id is null)
       and file_category::text in ('drawing','layout','photo','technical_task','proposal','contract','invoice','other')
       and file_size>0 and exists(select from jsonb_array_elements(pack->'files') x where f.id=(x->>'id')::uuid
          and file_size=(x->>'size')::bigint and file_category::text=x->>'category' and file_name=x->>'name');
     if n=0 or n<>jsonb_array_length(pack->'files') or amount>50000000 then raise exception 'invalid files'; end if;
     insert into public.lead_events(lead_id,client_id,channel,event_type,source_cta,metadata)
       values(l.id,l.client_id,'admin','document_bundle','admin_panel',pack||jsonb_build_object('actor',p_actor,'attempt',p_id));
   end if;
   insert into public.crm_message_attempts(id,lead_id,client_id,actor,proposal,targets)
     values(p_id,l.id,l.client_id,p_actor,has_proposal,targets);
   return;
 end if;
 select * into strict a from public.crm_message_attempts where id=p_id and lead_id=l.id and client_id=l.client_id and completed_at is null and actor=p_actor for update;
 if p_data->>'op' is distinct from 'result' or dest is null or not (a.targets ? dest) or a.results ? dest
    or outcome is null or outcome not in ('accepted','failed','unknown') or jsonb_typeof(details) is distinct from 'object'
    then raise exception 'invalid result'; end if;
 a.results:=a.results||jsonb_build_object(dest,outcome);
 insert into public.lead_events(lead_id,client_id,channel,event_type,source_cta,metadata)
 values(l.id,l.client_id,'admin',case when outcome<>'accepted' then 'file_delivery_failed'
  when details->>'address' is not null then 'business_letter_sent' else 'file_sent_via_leeloo' end,
  'admin_panel',details||jsonb_build_object('actor',p_actor,'attempt',p_id,'outcome',outcome));
 if outcome='accepted' and a.proposal and l.archived_at is null and l.status::text in ('new','in_progress','qualified','no_response') then
   update public.leads set status='proposal_sent' where id=l.id;
   insert into public.lead_events(lead_id,client_id,channel,event_type,source_cta,metadata)
    values(l.id,l.client_id,'admin','lead_updated','admin_panel',jsonb_build_object('actor',p_actor,'automatic',true,
    'reason','proposal_sent_via_leeloo','before',jsonb_build_object('status',l.status),'after',jsonb_build_object('status','proposal_sent')));
 end if;
 if a.results ?& array(select jsonb_array_elements_text(a.targets)) then
   if not exists(select from jsonb_each_text(a.results) where value<>'failed') then
     update public.lead_events set event_type='document_bundle_revoked' where lead_id=l.id and event_type='document_bundle' and metadata->>'attempt'=p_id::text;
   end if;
   if not exists(select from jsonb_each_text(a.results) where value='unknown') then a.completed_at:=clock_timestamp(); end if;
 end if;
 update public.crm_message_attempts set results=a.results,completed_at=a.completed_at where id=p_id;
end $$;
revoke all on function public.crm_message_attempt(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.crm_message_attempt(uuid,text,text,jsonb) to service_role;
commit;
