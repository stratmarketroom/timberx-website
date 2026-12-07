-- Persistent brute-force protection and privacy-safe audit for TimberX Admin login.
-- Run once in the Supabase SQL editor. The application safely falls back to
-- an in-memory limiter until these functions are available.

create table if not exists public.admin_login_rate_limits (
  key_hash text primary key,
  scope text not null check (scope in ('pair', 'email', 'ip')),
  failure_count integer not null default 0 check (failure_count >= 0),
  window_started_at timestamptz not null default now(),
  blocked_until timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_login_audit (
  id bigint generated always as identity primary key,
  email_hash text not null,
  ip_hash text,
  outcome text not null check (outcome in ('failure', 'success')),
  created_at timestamptz not null default now()
);

create index if not exists admin_login_audit_created_at_idx
  on public.admin_login_audit (created_at desc);

alter table public.admin_login_rate_limits enable row level security;
alter table public.admin_login_audit enable row level security;

revoke all on public.admin_login_rate_limits from anon, authenticated;
revoke all on public.admin_login_audit from anon, authenticated;
grant select, insert, update, delete on public.admin_login_rate_limits to service_role;
grant select, insert on public.admin_login_audit to service_role;
grant usage, select on sequence public.admin_login_audit_id_seq to service_role;

create or replace function public.timberx_admin_bump_login_limit(
  p_key_hash text,
  p_scope text,
  p_limit integer,
  p_window interval,
  p_block interval
) returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  current_row public.admin_login_rate_limits%rowtype;
  current_time timestamptz := clock_timestamp();
begin
  select * into current_row
  from public.admin_login_rate_limits
  where key_hash = p_key_hash and scope = p_scope
  for update;

  if not found then
    insert into public.admin_login_rate_limits (key_hash, scope, failure_count, window_started_at, updated_at)
    values (p_key_hash, p_scope, 1, current_time, current_time)
    returning * into current_row;
  else
    if current_row.window_started_at <= current_time - p_window then
      current_row.failure_count := 1;
      current_row.window_started_at := current_time;
      current_row.blocked_until := null;
    else
      current_row.failure_count := current_row.failure_count + 1;
    end if;

    if current_row.failure_count >= p_limit then
      current_row.blocked_until := greatest(
        coalesce(current_row.blocked_until, current_time),
        current_time + p_block
      );
    end if;

    update public.admin_login_rate_limits
    set failure_count = current_row.failure_count,
        window_started_at = current_row.window_started_at,
        blocked_until = current_row.blocked_until,
        updated_at = current_time
    where key_hash = p_key_hash;
  end if;

  if current_row.failure_count >= p_limit and current_row.blocked_until is null then
    current_row.blocked_until := current_time + p_block;
    update public.admin_login_rate_limits
    set blocked_until = current_row.blocked_until, updated_at = current_time
    where key_hash = p_key_hash;
  end if;

  return current_row.blocked_until;
end;
$$;

create or replace function public.timberx_admin_login_check(
  p_ip_hash text,
  p_email_hash text,
  p_pair_hash text
) returns table (allowed boolean, retry_after_seconds integer)
language sql
security definer
set search_path = public
as $$
  with active_block as (
    select max(blocked_until) as until_at
    from public.admin_login_rate_limits
    where blocked_until > clock_timestamp()
      and (
        (scope = 'pair' and key_hash = p_pair_hash) or
        (scope = 'email' and key_hash = p_email_hash) or
        (p_ip_hash <> '' and scope = 'ip' and key_hash = p_ip_hash)
      )
  )
  select
    coalesce(until_at <= clock_timestamp(), true) as allowed,
    coalesce(greatest(0, ceil(extract(epoch from (until_at - clock_timestamp())))::integer), 0)
  from active_block;
$$;

create or replace function public.timberx_admin_login_record_failure(
  p_ip_hash text,
  p_email_hash text,
  p_pair_hash text
) returns table (allowed boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  blocked_until timestamptz;
  candidate timestamptz;
begin
  blocked_until := public.timberx_admin_bump_login_limit(p_pair_hash, 'pair', 5, interval '15 minutes', interval '30 minutes');
  candidate := public.timberx_admin_bump_login_limit(p_email_hash, 'email', 10, interval '30 minutes', interval '30 minutes');
  blocked_until := greatest(blocked_until, candidate);

  if p_ip_hash <> '' then
    candidate := public.timberx_admin_bump_login_limit(p_ip_hash, 'ip', 30, interval '15 minutes', interval '30 minutes');
    blocked_until := greatest(blocked_until, candidate);
  end if;

  insert into public.admin_login_audit (email_hash, ip_hash, outcome)
  values (p_email_hash, nullif(p_ip_hash, ''), 'failure');

  return query select
    coalesce(blocked_until <= clock_timestamp(), true),
    coalesce(greatest(0, ceil(extract(epoch from (blocked_until - clock_timestamp())))::integer), 0);
end;
$$;

create or replace function public.timberx_admin_login_record_success(
  p_ip_hash text,
  p_email_hash text,
  p_pair_hash text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.admin_login_rate_limits
  where (scope = 'pair' and key_hash = p_pair_hash)
     or (scope = 'email' and key_hash = p_email_hash);

  insert into public.admin_login_audit (email_hash, ip_hash, outcome)
  values (p_email_hash, nullif(p_ip_hash, ''), 'success');

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.timberx_admin_bump_login_limit(text, text, integer, interval, interval) from public, anon, authenticated;
revoke all on function public.timberx_admin_login_check(text, text, text) from public, anon, authenticated;
revoke all on function public.timberx_admin_login_record_failure(text, text, text) from public, anon, authenticated;
revoke all on function public.timberx_admin_login_record_success(text, text, text) from public, anon, authenticated;

grant execute on function public.timberx_admin_login_check(text, text, text) to service_role;
grant execute on function public.timberx_admin_login_record_failure(text, text, text) to service_role;
grant execute on function public.timberx_admin_login_record_success(text, text, text) to service_role;
