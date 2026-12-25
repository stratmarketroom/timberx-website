-- Apply before enabling TIMBERX_CRM_SEQUENCE. Drain older writers first.
begin;
set local lock_timeout = '3s';
lock table public.leads in share row exclusive mode;
create sequence if not exists public.tx_lead_number start 1001;
select setval('public.tx_lead_number', greatest(
  (select last_value from public.tx_lead_number),
  coalesce((select max(substr(public_id,4)::bigint)+1 from public.leads
            where public_id ~ '^TX-[0-9]+$'),1001),
  (select last_value + is_called::int from public.tx_lead_number)
), false);

create or replace function public.tx_next_number() returns text
language plpgsql volatile security invoker set search_path = public, pg_temp as $$
declare code text;
begin
  -- A previous deployment may have written leads since migration or rollback.
  loop
    code := 'TX-' || nextval('public.tx_lead_number');
    exit when not exists(select 1 from public.leads where public_id=code);
  end loop;
  return code;
end $$;

-- The public retry key never doubles as the secret passed to Leeloo.
create table if not exists public.quiz_attempts (
  retry_id uuid primary key,
  ticket uuid not null unique default gen_random_uuid(),
  details jsonb not null,
  created_at timestamptz not null default now(),
  account_id text,
  person_id text,
  lead_id uuid unique references public.leads(id) on delete cascade
);
alter table public.quiz_attempts enable row level security;

create or replace function public.tx_prepare(p_retry uuid, p_details jsonb)
returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare a quiz_attempts;
begin
  if coalesce(p_details->>'productInterest','') not in ('Покрівельні ферми з МЗП',
    'Каркасні будинки','Клеєний брус і конструкції','Модульні будинки','Мономодулі','Інше')
    or p_details->'hasConsent' is distinct from 'true'::jsonb then
    raise exception 'Invalid quiz';
  end if;
  delete from quiz_attempts where lead_id is null and created_at < now()-interval '24 hours';
  insert into quiz_attempts(retry_id,details) values(p_retry,p_details)
    on conflict do nothing;
  select * into strict a from quiz_attempts where retry_id=p_retry for update;
  if a.details <> p_details or a.created_at < now()-interval '24 hours' or a.lead_id is not null then
    return null;
  end if;
  return 'Q-' || a.ticket;
end $$;

create or replace function public.tx_confirm(p_ticket uuid, p_account text, p_person text,
  p_channel text, p_connection text, p_email text)
returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  a quiz_attempts;
  d jsonb;
  owners uuid[];
  cid uuid;
  lid uuid;
  code text;
  mail text := nullif(lower(trim(p_email)),'');
begin
  if nullif(trim(p_account),'') is null or nullif(trim(p_person),'') is null
    or p_channel is null or p_channel not in ('telegram','email')
    or (p_channel='email' and (mail is null or mail !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$')) then
    raise exception 'Incomplete channel';
  end if;
  select * into strict a from quiz_attempts where ticket=p_ticket for update;
  if a.created_at < now()-interval '24 hours' then raise exception 'Expired ticket'; end if;
  -- Serialize identity resolution across distinct attempts by the same person.
  perform pg_advisory_xact_lock(hashtextextended('quiz-person:'||p_person,0));
  if p_channel='email' then
    perform pg_advisory_xact_lock(hashtextextended('quiz-mail:'||mail,0));
  end if;
  select array_agg(distinct client_id) into owners from (
    select client_id from leeloo_communication_channels where account_id=p_account or person_id=p_person
    union all
    select client_id from client_contacts where p_channel='email' and contact_type='email'
      and lower(trim(contact_value))=mail
  ) matches;
  if cardinality(owners)>1 or exists(select 1 from leeloo_communication_channels
    where account_id=p_account and person_id<>p_person) then raise exception 'Conflicting owners'; end if;
  cid := owners[1];
  -- Never restore a hidden contact or route a new channel to an obsolete card.
  if cid is not null then
    perform 1 from clients where id=cid and merged_into_client_id is null for update;
    if not found then raise exception 'Merged client'; end if;
    if p_channel='email' and exists(
      select 1 from client_contacts where client_id=cid and contact_type='email'
        and lower(trim(contact_value))=mail and hidden_at is not null
    ) then raise exception 'Inactive contact'; end if;
  end if;
  if a.lead_id is not null then
    if a.account_id<>p_account or a.person_id<>p_person then raise exception 'Ticket already used'; end if;
    select public_id into strict code from leads where id=a.lead_id and client_id=cid and initial_channel::text=p_channel;
    return code;
  end if;
  d := a.details;
  if cid is null then
    insert into clients(public_id,name) values('TXC-'||gen_random_uuid(),d->>'name') returning id into cid;
  end if;
  if p_channel='email' and not exists(select 1 from client_contacts where client_id=cid
      and contact_type='email' and lower(trim(contact_value))=mail) then
    insert into client_contacts(client_id,contact_type,contact_value,is_primary)
      values(cid,'email',mail,not exists(select 1 from client_contacts where client_id=cid and contact_type='email' and is_primary and hidden_at is null));
    if not found then raise exception 'Inactive contact'; end if;
  end if;
  if not exists(select 1 from leeloo_communication_channels where account_id=p_account) then
    insert into leeloo_communication_channels(client_id,account_id,person_id,communication_channel_id,channel_type,is_primary)
      values(cid,p_account,p_person,coalesce(nullif(p_connection,''),p_account),p_channel,
        not exists(select 1 from leeloo_communication_channels where client_id=cid));
  end if;
  code := tx_next_number();
  insert into leads(public_id,client_id,initial_channel,product_interest,product_interest_other,project_title,project_type,scale,location,timeline,
    source_page,source_cta,landing_page,referrer,utm_source,utm_medium,utm_campaign,utm_content,utm_term,gclid,fbclid)
  values(code,cid,p_channel::lead_channel,d->>'productInterest',
    case when d->>'productInterest'='Інше' then 'Загальне звернення із сайту' end,
    d->>'projectTitle',d->>'projectTitle',d->>'scale',d->>'location',d->>'timeline',
    d->>'sourcePage',d->>'sourceCta',d->>'landingPage',d->>'referrer',d->>'utmSource',d->>'utmMedium',
    d->>'utmCampaign',d->>'utmContent',d->>'utmTerm',d->>'gclid',d->>'fbclid') returning id into lid;
  insert into lead_events(client_id,lead_id,event_type,channel,source_page,source_cta,landing_page,referrer,
    utm_source,utm_medium,utm_campaign,utm_content,utm_term,metadata)
  select cid,lid,'quiz_submitted',initial_channel,source_page,source_cta,landing_page,referrer,
    utm_source,utm_medium,utm_campaign,utm_content,utm_term,
    jsonb_build_object('personal_data_consent',true,'product_interest',product_interest,
      'project_title',d->>'projectTitle','project_type',d->>'projectTitle',
      'project_category',d->>'projectCategory','project_slug',d->>'projectSlug',
      'submitted_phone',d->>'phone','submitted_name',d->>'name','gclid',gclid,'fbclid',fbclid)
    from leads where id=lid;
  update quiz_attempts set account_id=p_account,person_id=p_person,lead_id=lid,details='{}' where ticket=p_ticket;
  return code;
end $$;

-- The authenticated webhook maps the actual LGT ID to p_direction.
-- Check under the same row lock as confirmation, including after details are cleared.
create or replace function public.tx_confirm_form(p_ticket uuid, p_account text, p_person text,
  p_channel text, p_connection text, p_email text, p_direction text)
returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare expected text;
begin
  select coalesce(a.details->>'productInterest',l.product_interest) into strict expected
    from quiz_attempts a left join leads l on l.id=a.lead_id
    where a.ticket=p_ticket for update of a;
  if expected is null or expected is distinct from p_direction then
    raise exception 'Mismatched quiz direction';
  end if;
  return tx_confirm(p_ticket,p_account,p_person,p_channel,p_connection,p_email);
end $$;

revoke all on function public.tx_confirm_form(uuid,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.tx_confirm_form(uuid,text,text,text,text,text,text) to service_role;
revoke all on public.quiz_attempts, public.tx_lead_number from public, anon, authenticated;
grant select,insert,update,delete on public.quiz_attempts to service_role;
grant usage on sequence public.tx_lead_number to service_role;
revoke all on function public.tx_next_number(), public.tx_prepare(uuid,jsonb),
  public.tx_confirm(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.tx_next_number(), public.tx_prepare(uuid,jsonb),
  public.tx_confirm(uuid,text,text,text,text,text) to service_role;
notify pgrst, 'reload schema';
commit;
