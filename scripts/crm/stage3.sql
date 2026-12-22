-- Review only. Run once after checking the target schema and roles.
begin;
create table public.lead_work_history (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid not null references public.leads(id) on delete restrict,
 kind text not null check(kind in ('create','edit','finish','pin','unpin')),
 task_id uuid, title text, owner_name text, due_at timestamptz,
 note_id uuid references public.lead_events(id) on delete restrict,
 actor text not null check(length(btrim(actor)) between 1 and 200),
 created_at timestamptz not null default clock_timestamp(),
 check ((kind in ('create','edit','finish') and task_id is not null
   and title is not null and length(btrim(title)) between 1 and 300
   and owner_name is not null and length(btrim(owner_name)) between 1 and 120
   and due_at is not null and note_id is null)
   or (kind in ('pin','unpin') and task_id is null and title is null and owner_name is null
   and due_at is null and (kind='pin')=(note_id is not null)))
);
create index lead_work_latest on public.lead_work_history(lead_id,task_id,created_at desc,id desc);
alter table public.lead_work_history enable row level security;
revoke all on public.lead_work_history from public, anon, authenticated, service_role;
grant select on public.lead_work_history to service_role;
create policy crm_service_read on public.lead_work_history for select to service_role using (true);

-- Serialized per application. Each change includes the version the manager saw.
create function public.save_lead_work(p_code text,p_actor text,p_data jsonb)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare
 l public.leads%rowtype;
 prev public.lead_work_history%rowtype;
 op text := p_data->>'op';
 target uuid := (p_data->>'target')::uuid;
 expected uuid := (p_data->>'version')::uuid;
 n uuid;
 wall timestamp;
 due timestamptz;
 body text := btrim(p_data->>'body');
begin
 select * into strict l from public.leads where public_id=p_code and archived_at is null for update;
 if op in ('note','agreement') then
   if body is null or length(body) not between 1 and 4000 then raise exception 'invalid note'; end if;
   insert into public.lead_events(client_id,lead_id,event_type,channel,source_cta,metadata)
   values(l.client_id,l.id,'manager_note','admin','admin_panel',jsonb_build_object('actor',p_actor,'text',body))
   returning id into n;
   if op='note' then return; end if;
   op:='pin';
 elsif op='pin' then
   select id into strict n from public.lead_events where lead_id=l.id and id=target and event_type='manager_note';
 elsif op is null or op not in ('unpin','create','edit','finish') then raise exception 'bad operation';
 end if;
 if op in ('pin','unpin') then target:=null;
 elsif op='create' then target:=gen_random_uuid();
 elsif target is null then raise exception 'missing task';
 end if;
 select * into prev from public.lead_work_history where lead_id=l.id and task_id is not distinct from target
 order by created_at desc,id desc limit 1;
 if prev.id is distinct from expected or (op in ('edit','finish') and (prev.id is null or prev.kind='finish'))
    or (op='unpin' and prev.note_id is null) then raise exception 'stale version' using errcode='40001'; end if;
 if op in ('create','edit') then
   wall:=(p_data->>'due')::timestamp;
   due:=wall at time zone 'Europe/Kyiv';
   if wall is null or (due at time zone 'Europe/Kyiv')<>wall
      or ((due-interval '1 hour') at time zone 'Europe/Kyiv')=wall
      or ((due+interval '1 hour') at time zone 'Europe/Kyiv')=wall then
      raise exception 'invalid Kyiv time' using errcode='22007';
   end if;
   prev.title:=btrim(p_data->>'title'); prev.owner_name:=btrim(p_data->>'owner'); prev.due_at:=due;
 end if;
 insert into public.lead_work_history(lead_id,kind,task_id,title,owner_name,due_at,note_id,actor)
 values(l.id,op,target,prev.title,prev.owner_name,prev.due_at,n,p_actor);
end
$$;
revoke all on function public.save_lead_work(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.save_lead_work(text,text,jsonb) to service_role;
commit;
