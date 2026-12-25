-- Apply after quiz-intake and quiz-recovery. Keep tx_confirm for older forms.
begin;
set local lock_timeout = '3s';
alter table public.quiz_attempts add column if not exists email_state text
  check (email_state in ('queued','requested','failed','confirmed'));

create or replace function public.tx_register_email(p_retry uuid,p_details jsonb,p_email text)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  a quiz_attempts;
  d jsonb := p_details;
  mail text := lower(trim(p_email));
  code text;
  owners uuid[];
  cid uuid;
  lid uuid;
  token text;
begin
  if mail is null or length(mail)>254 or mail !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    or d->'hasConsent' is distinct from 'true'::jsonb then raise exception 'Invalid request'; end if;
  perform pg_advisory_xact_lock(hashtextextended('quiz-retry:'||p_retry,0));
  select * into a from quiz_attempts where retry_id=p_retry for update;
  if found then
    -- A replay can read the original receipt but must never trigger another email.
    select l.public_id into strict code from leads l where l.id=a.lead_id
      and a.email_state is not null and l.product_interest=d->>'productInterest'
      and exists(select from client_contacts where client_id=l.client_id and contact_type='email'
        and lower(trim(contact_value))=mail and hidden_at is null);
    return jsonb_build_object('code',code);
  end if;
  token := tx_prepare(p_retry,d);
  if token is null then raise exception 'Invalid request'; end if;
  perform pg_advisory_xact_lock(hashtextextended('quiz-mail:'||mail,0));
  select array_agg(distinct client_id) into owners from client_contacts
    where contact_type='email' and lower(trim(contact_value))=mail;
  if cardinality(owners)>1 then raise exception 'Conflicting owners'; end if;
  cid := owners[1];
  if cid is null then
    insert into clients(public_id,name) values('TXC-'||gen_random_uuid(),d->>'name') returning id into cid;
    insert into client_contacts(client_id,contact_type,contact_value,is_primary)
      values(cid,'email',mail,true);
    if not found then raise exception 'Inactive contact'; end if;
  else
    perform 1 from clients where id=cid and merged_into_client_id is null for update;
    if not found or exists(select from client_contacts where client_id=cid and contact_type='email'
      and lower(trim(contact_value))=mail and hidden_at is not null) then raise exception 'Inactive contact'; end if;
  end if;
  code := tx_next_number();
  insert into leads(public_id,client_id,initial_channel,product_interest,product_interest_other,project_title,project_type,scale,location,timeline,
    source_page,source_cta,landing_page,referrer,utm_source,utm_medium,utm_campaign,utm_content,utm_term,gclid,fbclid)
  values(code,cid,'email'::lead_channel,d->>'productInterest',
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
      'submitted_email',mail,'email_verified',false,'submitted_phone',d->>'phone','submitted_name',d->>'name','gclid',gclid,'fbclid',fbclid)
    from leads where id=lid;
  update quiz_attempts set lead_id=lid,email_state='queued',details='{}' where retry_id=p_retry;
  return jsonb_build_object('code',code,'ticket',token);
end $$;

-- Only the signed Leeloo event can claim a communication channel.
create or replace function public.tx_confirm_form(p_ticket uuid, p_account text, p_person text,
  p_channel text, p_connection text, p_email text, p_direction text)
returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  a quiz_attempts;
  expected text;
  cid uuid;
  mail text := lower(trim(p_email));
  code text;
begin
  select * into strict a from quiz_attempts where ticket=p_ticket for update;
  select coalesce(a.details->>'productInterest',l.product_interest) into expected
    from (select 1) x left join leads l on l.id=a.lead_id;
  if expected is null or expected is distinct from p_direction then raise exception 'Mismatched quiz direction'; end if;
  if a.email_state is null then
    return tx_confirm(p_ticket,p_account,p_person,p_channel,p_connection,p_email);
  end if;
  if p_channel is distinct from 'email' or nullif(trim(p_account),'') is null or nullif(trim(p_person),'') is null
    or a.created_at < now()-interval '24 hours' or mail is null then raise exception 'Invalid email confirmation'; end if;
  perform pg_advisory_xact_lock(hashtextextended('quiz-person:'||p_person,0));
  perform pg_advisory_xact_lock(hashtextextended('quiz-mail:'||mail,0));
  select l.client_id,l.public_id into strict cid,code from leads l join clients c on c.id=l.client_id
    where l.id=a.lead_id and c.merged_into_client_id is null and l.initial_channel='email' for update of c;
  if not exists(select from lead_events where lead_id=a.lead_id and event_type='quiz_submitted'
       and metadata->>'submitted_email'=mail)
    or not exists(select from client_contacts where client_id=cid and contact_type='email' and lower(trim(contact_value))=mail and hidden_at is null)
    or exists(select from client_contacts where contact_type='email' and lower(trim(contact_value))=mail and (client_id<>cid or hidden_at is not null))
    or exists(select from leeloo_communication_channels where (account_id=p_account or person_id=p_person)
      and (client_id<>cid or person_id is distinct from p_person))
    or (a.account_id is not null and (a.account_id<>p_account or a.person_id is distinct from p_person))
    then raise exception 'Conflicting owners'; end if;
  if not exists(select from leeloo_communication_channels where account_id=p_account) then
    insert into leeloo_communication_channels(client_id,account_id,person_id,communication_channel_id,channel_type,is_primary)
      values(cid,p_account,p_person,coalesce(nullif(p_connection,''),p_account),'email',
        not exists(select from leeloo_communication_channels where client_id=cid));
  end if;
  update quiz_attempts set account_id=p_account,person_id=p_person,email_state='confirmed' where ticket=p_ticket;
  return code;
end $$;
revoke all on function public.tx_register_email(uuid,jsonb,text), public.tx_confirm_form(uuid,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.tx_register_email(uuid,jsonb,text), public.tx_confirm_form(uuid,text,text,text,text,text,text) to service_role;
notify pgrst,'reload schema';
commit;
