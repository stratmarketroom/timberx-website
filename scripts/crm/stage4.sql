-- Local review only. Do not enable with legacy recipient readers.
begin;
alter table public.client_contacts add column hidden_at timestamptz;
create table public.contact_changes(
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references public.clients(id),
 contact_id uuid not null references public.client_contacts(id),
 action text not null check(action in ('hide','restore','primary')),
 previous_primary uuid[] not null,
 actor text not null,
 created_at timestamptz not null default clock_timestamp()
);
create index contact_changes_client on public.contact_changes(client_id,created_at desc);
create table public.lead_draft_recipients(
 lead_id uuid not null references public.leads(id),
 editor text not null,
 contact_id uuid not null references public.client_contacts(id),
 primary key(lead_id,editor,contact_id)
);
alter table public.contact_changes enable row level security;
alter table public.lead_draft_recipients enable row level security;
revoke all on public.contact_changes,public.lead_draft_recipients from public,anon,authenticated,service_role;

create function public.crm_contact_key(t text,v text) returns text
language sql immutable set search_path=pg_catalog as $$
 select case when t='phone' then regexp_replace(regexp_replace(v,'[^0-9]','','g'), '^(0[0-9]{9})$', '38\1')
 else lower(btrim(v)) end
$$;
-- Imports use INSERT. Suppress re-import of hidden values, including formatting variants.
create function public.guard_contact_import() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.contact_type in ('email','phone') then
  perform 1 from public.clients where id=new.client_id for update;
  if exists(select from public.client_contacts c where c.client_id=new.client_id and c.contact_type=new.contact_type
    and c.hidden_at is not null and public.crm_contact_key(c.contact_type::text,c.contact_value)=public.crm_contact_key(new.contact_type::text,new.contact_value))
  then return null; end if;
 end if;
 return new;
end $$;
create trigger crm_guard_import before insert on public.client_contacts for each row execute function public.guard_contact_import();

create function public.crm_contacts(p_code text,p_actor text,p_editor text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
 l public.leads%rowtype;
 c public.client_contacts%rowtype;
 op text:=p_data->>'op';
 replacement uuid:=(p_data->>'replacement')::uuid;
 ids uuid[];
 prior uuid[];
 ver uuid;
begin
 select * into strict l from public.leads where public_id=p_code;
 if op is null or op not in ('read','hide','restore','primary','recipients','validate') then raise exception 'invalid action'; end if;
 if op<>'read' then
   select * into strict l from public.leads where public_id=p_code for update;
   if l.archived_at is not null then raise exception 'archived'; end if;
   perform 1 from public.clients where id=l.client_id for update;
 end if;
 select id into ver from public.contact_changes where client_id=l.client_id order by created_at desc,id desc limit 1;
 if op='read' then
   return jsonb_build_object('version',ver,
   'contacts',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'type',contact_type,'value',contact_value,'label',label,'primary',is_primary,'hidden',hidden_at is not null) order by is_primary desc,id),'[]') from public.client_contacts where client_id=l.client_id),
   'draft',(select coalesce(jsonb_agg(c1.id order by c1.id),'[]') from public.lead_draft_recipients r join public.client_contacts c1 on r.contact_id=c1.id where r.lead_id=l.id and r.editor=p_editor and c1.client_id=l.client_id and c1.hidden_at is null and c1.contact_type='email'),
   'log',(select coalesce(jsonb_agg(x order by x.created_at desc),'[]') from (select action,actor,created_at from public.contact_changes where client_id=l.client_id order by created_at desc limit 50) x));
 end if;
 if ver is distinct from (p_data->>'version')::uuid then raise exception 'stale' using errcode='40001'; end if;
 if op in ('recipients','validate') then
   if jsonb_typeof(p_data->'ids') is distinct from 'array' then raise exception 'invalid list'; end if;
   ids:=array(select jsonb_array_elements_text(p_data->'ids')::uuid);
   if (op='validate' and cardinality(ids)=0) or cardinality(ids)<>(select count(distinct lower(btrim(contact_value))) from public.client_contacts
    where client_id=l.client_id and id=any(ids) and contact_type='email' and hidden_at is null
      and contact_value ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
   then raise exception 'invalid recipients' using errcode='22023'; end if;
   if op='validate' then
    return (select jsonb_agg(contact_value order by id) from public.client_contacts where id=any(ids) and client_id=l.client_id and hidden_at is null and contact_type='email');
   end if;
   delete from public.lead_draft_recipients where lead_id=l.id and editor=p_editor;
   insert into public.lead_draft_recipients select l.id,p_editor,unnest(ids);
   return 'true';
 end if;
 select * into strict c from public.client_contacts where client_id=l.client_id and id=(p_data->>'target')::uuid
   and contact_type in ('email','phone') and (hidden_at is not null)=(op='restore') for update;
 ids:=array(select id from public.client_contacts where client_id=l.client_id and contact_type=c.contact_type
    and public.crm_contact_key(contact_type::text,contact_value)=public.crm_contact_key(c.contact_type::text,c.contact_value));
 prior:=array(select id from public.client_contacts where client_id=l.client_id and contact_type=c.contact_type and hidden_at is null and is_primary);
 if op='hide' then
   update public.client_contacts set hidden_at=clock_timestamp(),is_primary=false where id=any(ids);
   delete from public.lead_draft_recipients where contact_id=any(ids);
   if prior && ids and exists(select from public.client_contacts where client_id=l.client_id and contact_type=c.contact_type and hidden_at is null) then
    if not exists(select from public.client_contacts where client_id=l.client_id and contact_type=c.contact_type and hidden_at is null and id=replacement)
    then raise exception 'replacement required' using errcode='22023'; end if;
   else replacement:=null; end if;
 elsif op='restore' then
   update public.client_contacts set hidden_at=null,is_primary=false where id=any(ids);
   replacement:=case when p_data->>'primary'='true' then c.id end;
 else replacement:=c.id;
 end if;
 if replacement is not null then
  update public.client_contacts set is_primary=false where client_id=l.client_id and contact_type=c.contact_type and is_primary;
  update public.client_contacts set is_primary=true where id=replacement;
 end if;
 insert into public.contact_changes(client_id,contact_id,action,previous_primary,actor) values(l.client_id,c.id,op,prior,p_actor);
 return 'true';
end $$;
revoke all on function public.crm_contacts(text,text,text,jsonb), public.guard_contact_import(),public.crm_contact_key(text,text) from public,anon,authenticated;
grant execute on function public.crm_contacts(text,text,text,jsonb) to service_role;
commit;
