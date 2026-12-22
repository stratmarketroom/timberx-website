-- Rehearsal only. The CRM merge RPC moves channels and leads before messages,
-- then records the merge on the client and in the audit table.
begin;
create or replace function public.retain_chat_assignment() returns trigger
language plpgsql set search_path=pg_catalog as $$
begin
 if new.lead_id is null then new.lead_id:=old.lead_id; end if;
 if new.client_id is distinct from old.client_id and
    (new.account_id is distinct from old.account_id or new.lead_id is distinct from old.lead_id
     or not exists(select from public.leeloo_communication_channels
       where client_id=new.client_id and account_id=old.account_id)) then
   raise exception 'chat client mismatch';
 end if;
 if new.lead_id is not null and (new.lead_id is distinct from old.lead_id or new.client_id is distinct from old.client_id)
   and not exists(select from public.leads where id=new.lead_id and client_id=new.client_id)
 then raise exception 'chat application mismatch'; end if;
 return new;
end $$;

create function public.check_chat_merge() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
 if not exists(
  select from public.clients c join public.client_merge_audit a on a.source_client_id=c.id
   and a.target_client_id=c.merged_into_client_id
  where c.id=old.client_id and c.merged_into_client_id=new.client_id
 ) then raise exception 'chat client mismatch'; end if;
 return null;
end $$;
create constraint trigger check_chat_merge after update on public.leeloo_chat_messages
 deferrable initially deferred for each row when (old.client_id is distinct from new.client_id)
 execute function public.check_chat_merge();

create function public.guard_pending_merge() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
 if exists(select from public.crm_message_attempts where client_id in (old.id,new.merged_into_client_id)
      and completed_at is null) then raise exception 'pending delivery'; end if;
 return new;
end $$;
create trigger guard_pending_merge before update of merged_into_client_id on public.clients
 for each row when (new.merged_into_client_id is not null and old.merged_into_client_id is distinct from new.merged_into_client_id)
 execute function public.guard_pending_merge();
revoke all on function public.check_chat_merge(),public.guard_pending_merge() from public,anon,authenticated,service_role;
commit;
