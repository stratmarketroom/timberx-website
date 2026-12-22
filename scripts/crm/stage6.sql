-- Local rehearsal only. Imports do not own manual project assignments.
begin;
create function public.retain_chat_assignment() returns trigger
language plpgsql set search_path=pg_catalog as $$
begin
 if new.client_id is distinct from old.client_id then raise exception 'chat client mismatch'; end if;
 if new.lead_id is null then new.lead_id:=old.lead_id; end if;
 if new.lead_id is distinct from old.lead_id and not exists(
   select from public.leads where id=new.lead_id and client_id=new.client_id
 ) then raise exception 'chat application mismatch'; end if;
 return new;
end $$;
create trigger retain_chat_assignment before update of lead_id,client_id on public.leeloo_chat_messages
 for each row execute function public.retain_chat_assignment();
commit;
