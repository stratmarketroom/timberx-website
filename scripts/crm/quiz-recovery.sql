-- Keep unconfirmed details for a week. The ticket still expires in 24 hours.
begin;
set local lock_timeout = '3s';
do $migration$
declare
  def text := pg_get_functiondef('public.tx_prepare(uuid,jsonb)'::regprocedure);
  old_clause text := 'delete from quiz_attempts where lead_id is null and created_at < now()-interval ''24 hours'';';
  new_clause text := 'delete from quiz_attempts where lead_id is null and created_at < now()-interval ''7 days'';';
begin
  if position(old_clause in def) > 0 then
    execute replace(def,old_clause,new_clause);
  elsif position(new_clause in def) = 0 then
    raise exception 'Unexpected tx_prepare cleanup rule';
  end if;
end $migration$;
-- The browser must prove possession of BOTH identifiers. Never return contact data.
create or replace function public.tx_quiz_recovery(p_retry uuid, p_ticket uuid, p_email text)
returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare a public.quiz_attempts;
begin
  select * into a from public.quiz_attempts where retry_id=p_retry and ticket=p_ticket for update;
  if not found or a.created_at < now()-interval '24 hours' then return 'unavailable'; end if;
  if a.lead_id is not null then return 'confirmed'; end if;
  if a.details->'hasConsent' is distinct from 'true'::jsonb then return 'unavailable'; end if;
  if a.details ? 'recoveryEmail' then return 'saved'; end if;
  if a.created_at > now()-interval '2 minutes' then return 'waiting'; end if;
  if p_email is null then return 'pending'; end if;
  if length(p_email)>254 or p_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    return 'unavailable';
  end if;
  update public.quiz_attempts set details = details || jsonb_build_object('recoveryEmail',p_email)
    where ticket=p_ticket and lead_id is null;
  return 'saved';
end $$;
revoke all on function public.tx_quiz_recovery(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.tx_quiz_recovery(uuid,uuid,text) to service_role;
notify pgrst, 'reload schema';
commit;
