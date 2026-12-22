-- Local rehearsal. Keep the existing RPC, grants and pre-merge audit snapshots.
begin;
create function public.reconcile_merge_contacts(src uuid,dst uuid) returns void
language plpgsql set search_path=pg_catalog as $$
declare
 s public.client_contacts%rowtype;
 t public.client_contacts%rowtype;
 matches uuid[];
begin
 perform 1 from public.client_contacts where client_id in (src,dst) order by id for update;
 for s in select * from public.client_contacts where client_id=src and contact_type in ('email','phone') order by id loop
   select array_agg(id) into matches from public.client_contacts
    where client_id=dst and contact_type=s.contact_type
    and public.crm_contact_key(contact_type::text,contact_value)=public.crm_contact_key(s.contact_type::text,s.contact_value);
   if matches is null then continue; end if;
   if cardinality(matches)<>1 then raise exception 'ambiguous duplicate contacts'; end if;
   select * into strict t from public.client_contacts where id=matches[1];
   if s.hidden_at is not null or t.hidden_at is not null then
     update public.client_contacts set hidden_at=coalesce(t.hidden_at,s.hidden_at),is_primary=false where id=t.id;
     delete from public.lead_draft_recipients where contact_id in (s.id,t.id);
   else
     insert into public.lead_draft_recipients(lead_id,editor,contact_id)
      select lead_id,editor,t.id from public.lead_draft_recipients where contact_id=s.id on conflict do nothing;
     delete from public.lead_draft_recipients where contact_id=s.id;
   end if;
   update public.contact_changes set contact_id=t.id where contact_id=s.id;
   delete from public.client_contacts where id=s.id;
 end loop;
 update public.contact_changes set client_id=dst where client_id=src;
end $$;
revoke all on function public.reconcile_merge_contacts(uuid,uuid) from public,anon,authenticated,service_role;
do $$
declare
 def text:=pg_get_functiondef('public.timberx_merge_clients(uuid,uuid,text)'::regprocedure);
 anchor text:='delete from public.client_contacts source_contact';
begin
 if array_length(string_to_array(def,anchor),1)<>2 or position('reconcile_merge_contacts' in def)>0
 or position('v_source_snapshot :=' in def)=0 or position('v_source_snapshot :=' in def)>position(anchor in def)
 then raise exception 'review merge function before applying'; end if;
 execute replace(def,anchor,'perform public.reconcile_merge_contacts(p_source_client_id,p_target_client_id); '||anchor);
end $$;
commit;
