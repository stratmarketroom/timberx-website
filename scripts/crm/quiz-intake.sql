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
  if coalesce(p_details->>'productInterest','') not in ('Покрівельні ферми з МЗП','Каркасні будинки','Клеєний брус і конструкції','Модульні будинки','Інше')
    or p_details ? 'confirmedEvent'
    or (case when p_details->>'kind'='truss_direct' then
      p_details->>'productInterest' is distinct from 'Покрівельні ферми з МЗП'
      or coalesce(p_details->>'sourcePage','') !~ '^/derevyani-fermy-mzp/?$'
      or coalesce(p_details->>'sourceCta','') not in ('truss_header','truss_mobile')
      or p_details ?| array['name','phone','email','scale','timeline','location','hasConsent']
    when p_details->>'kind'='frame_direct' then
      p_details->>'productInterest' is distinct from 'Каркасні будинки'
      or coalesce(p_details->>'sourcePage','') !~ '^/(karkasno-panelni-budynky|proekty/(karkasno-panelnyi-budynok-77m|panelno-modulnyi-budynok-93m))/?$'
      or coalesce(p_details->>'sourceCta','') not in ('frame_community','frame_individual','frame_drawings','frame_header','frame_mobile')
      or (p_details->>'sourcePage' like '/proekty/%' and p_details->>'sourceCta' not in ('frame_header','frame_mobile'))
      or p_details ?| array['name','phone','email','scale','timeline','location','hasConsent']
    when p_details->>'kind'='glulam_direct' then
      p_details->>'productInterest' is distinct from 'Клеєний брус і конструкції'
      or coalesce(p_details->>'sourcePage','') !~ '^/kleyeni-konstruktsii(/dlya-genpidriadnykiv)?/?$'
      or coalesce(p_details->>'sourceCta','') not in ('glulam_hero','glulam_production','glulam_header','glulam_mobile')
      or (p_details->>'sourcePage' like '%/dlya-genpidriadnykiv%' and p_details->>'sourceCta' in ('glulam_hero','glulam_production'))
      or p_details ?| array['name','phone','email','scale','timeline','location','hasConsent']
    when p_details->>'kind'='modular_direct' then
      p_details->>'productInterest' is distinct from 'Модульні будинки'
      or coalesce(p_details->>'sourcePage','') !~ '^/modulni-budynky(/(dlya-developeriv|dlya-gromad|dlya-zhk|faq|proekty(/[a-z0-9-]+)?))?/?$'
      or coalesce(p_details->>'sourceCta','') not in ('modular_header','modular_mobile')
      or p_details ?| array['name','phone','email','scale','timeline','location','hasConsent']
    when p_details->>'kind'='general_direct' then
      p_details->>'productInterest' is distinct from 'Інше'
      or coalesce(p_details->>'sourcePage','') !~ '^/($|[^/])'
      or coalesce(p_details->>'sourceCta','') not in ('general_header','general_mobile','contacts_channels',
        'production_hero','production_project','home_email','footer_email','contacts_email','contacts_email_button',
        'crew_hero','crew_kit','crew_economics','crew_estimate',
        'community_hero','community_kit','community_economics','community_estimate',
        'builders_hero','builders_economics','builders_estimate',
        'factory_hero','factory_materials','factory_economics','factory_estimate')
      or (p_details->>'sourceCta' in ('factory_hero','factory_materials','factory_economics','factory_estimate')
          and p_details->>'sourcePage' !~ '^/rishennia/dlya-zavodiv-ta-vyrobnytstv/?$')
      or (p_details->>'sourceCta' in ('crew_hero','crew_kit','crew_economics','crew_estimate')
          and p_details->>'sourcePage' !~ '^/rishennia/dlya-bryhad/?$')
      or (p_details->>'sourceCta' in ('community_hero','community_kit','community_economics','community_estimate')
          and p_details->>'sourcePage' !~ '^/modulni-budynky/dlya-gromad/?$')
      or (p_details->>'sourceCta' in ('builders_hero','builders_economics','builders_estimate')
          and p_details->>'sourcePage' !~ '^/rishennia/dlya-budivelnykh-kompaniy/?$')
      or p_details ?| array['name','phone','email','scale','timeline','location','hasConsent']
    else p_details->'hasConsent' is distinct from 'true'::jsonb end) then
    raise exception 'Invalid quiz';
  end if;
  delete from quiz_attempts where lead_id is null and created_at < now()-interval '24 hours';
  insert into quiz_attempts(retry_id,details) values(p_retry,p_details)
    on conflict do nothing;
  select * into strict a from quiz_attempts where retry_id=p_retry for update;
  if a.details <> p_details or a.created_at < now()-interval '24 hours' or a.lead_id is not null or a.account_id is not null then
    return null;
  end if;
  return 'Q-' || a.ticket;
end $$;

create or replace function public.tx_confirm_routed(p_form text, p_ticket uuid, p_account text, p_person text,
  p_channel text, p_connection text, p_email text)
returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  a quiz_attempts;
  d jsonb;
  owners uuid[];
  matches_ids uuid[];
  requested_model text;
  eid uuid;
  routing text;
  contact_event text;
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
  -- Check even on retries, when details have already been cleared.
  if (case p_form when '893ihl' then 'Покрівельні ферми з МЗП'
                  when 'ag6c2b' then 'Каркасні будинки'
                  when 'otxyt4' then 'Клеєний брус і конструкції'
                  when 'vy1vvo' then 'Модульні будинки'
                  when 'jto6ee' then 'Інше' when 'f5zldy' then 'Інше' end) is distinct from
      coalesce(a.details->>'productInterest',(select product_interest from leads where id=a.lead_id))
      or p_form is null or p_form not in ('893ihl','ag6c2b','otxyt4','vy1vvo','jto6ee','f5zldy') then
    raise exception 'Wrong quiz form';
  end if;
  -- Both forms share a direction. Bind the channel and exact form even on retry.
  if p_form in ('jto6ee','f5zldy') and (
    (p_form='f5zldy' and p_channel<>'email') or
    p_form is distinct from coalesce(a.details->>'confirmedForm',
      case when a.details->>'kind'='general_direct' and a.details->>'sourceCta' in
        ('home_email','footer_email','contacts_email','contacts_email_button') then 'f5zldy' else 'jto6ee' end)
  ) then raise exception 'Wrong general form'; end if;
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
  -- The locked client serializes independent clicks, including channel changes.
  -- Direct contacts can share a lead, so use the history event as their receipt.
  contact_event := case when p_form='893ihl' then 'truss_contact_confirmed'
                        when p_form in ('jto6ee','f5zldy') then 'general_contact_confirmed'
                        when p_form='vy1vvo' then 'modular_contact_confirmed'
                        when p_form='otxyt4' then 'glulam_contact_confirmed' else 'frame_contact_confirmed' end;
  if a.account_id is not null then
    if a.account_id<>p_account or a.person_id<>p_person then raise exception 'Ticket already used'; end if;
    select lead_id into strict lid from lead_events where id=(d->>'confirmedEvent')::uuid
      and client_id=cid and channel::text=p_channel and event_type=contact_event;
    return 'DIRECT:'||cid||':'||coalesce(lid::text,'');
  end if;
  -- The API derives these catalog values from the page, never from free text.
  if p_form in ('ag6c2b','vy1vvo') and d ? 'projectSlug' then
    requested_model := lower(trim(coalesce(d->>'projectType', d->>'projectTitle')));
  end if;
  matches_ids := array(select id from leads where client_id=cid and archived_at is null
    and product_interest=d->>'productInterest'
    and (contact_event<>'general_contact_confirmed' or product_interest_other='Загальне звернення із сайту')
    and (requested_model is null or
      lower(trim(coalesce(nullif(trim(project_type),''),project_title)))
        in (requested_model,lower(trim(d->>'projectTitle'))))
    order by id limit 2 for update);
  routing := case cardinality(matches_ids) when 0 then 'new' when 1 then 'repeat' else 'pending' end;
  -- A lead with no identified model might be the same request.
  if requested_model is not null and routing='new' and exists(
    select 1 from leads where client_id=cid and archived_at is null
      and product_interest=d->>'productInterest'
      and coalesce(nullif(trim(project_type),''),'Інше')='Інше'
  ) then routing := 'pending'; end if;
  -- A general message may concern a specific project. Let its owner choose.
  if contact_event='general_contact_confirmed' and routing='new' and exists(
    select 1 from leads where client_id=cid and archived_at is null
  ) then routing := 'pending'; end if;
  -- A different location may be another construction site. Ask the manager.
  if routing='repeat' and exists(
    select 1 from leads where id=matches_ids[1] and nullif(trim(location),'') is not null
      and nullif(trim(d->>'location'),'') is not null and lower(trim(location))<>lower(trim(d->>'location'))
  ) then routing := 'pending'; end if;
  if routing='repeat' then lid := matches_ids[1]; end if;
  if routing='new' then
    code := tx_next_number();
    insert into leads(public_id,client_id,initial_channel,product_interest,product_interest_other,project_title,project_type,scale,location,timeline,
      source_page,source_cta,landing_page,referrer,utm_source,utm_medium,utm_campaign,utm_content,utm_term,gclid,fbclid)
    values(code,cid,p_channel::lead_channel,d->>'productInterest',
      case when d->>'productInterest'='Інше' then 'Загальне звернення із сайту' end,d->>'projectTitle',coalesce(d->>'projectType',d->>'projectTitle'),d->>'scale',d->>'location',d->>'timeline',
      d->>'sourcePage',d->>'sourceCta',d->>'landingPage',d->>'referrer',d->>'utmSource',d->>'utmMedium',
      d->>'utmCampaign',d->>'utmContent',d->>'utmTerm',d->>'gclid',d->>'fbclid') returning id into lid;
  end if;
  insert into lead_events(client_id,lead_id,event_type,channel,source_page,source_cta,landing_page,referrer,
    utm_source,utm_medium,utm_campaign,utm_content,utm_term,metadata)
  values(cid,lid,contact_event,p_channel::lead_channel,d->>'sourcePage',d->>'sourceCta',
    d->>'landingPage',d->>'referrer',d->>'utmSource',d->>'utmMedium',d->>'utmCampaign',d->>'utmContent',
    d->>'utmTerm',jsonb_build_object('routing',routing,'gclid',d->>'gclid','fbclid',d->>'fbclid',
    'product_interest',d->>'productInterest','leeloo_account_id',p_account,'leeloo_person_id',p_person)
    || case when d ? 'projectTitle' then jsonb_build_object('project_title',d->>'projectTitle',
      'project_type',coalesce(d->>'projectType',d->>'projectTitle'),'project_slug',d->>'projectSlug',
      'project_category',case when p_form='ag6c2b' then 'frame' else 'modular' end) else '{}'::jsonb end
    || case when d->'hasConsent'='true'::jsonb then jsonb_build_object('personal_data_consent',true,
      'submitted_phone',d->>'phone','submitted_name',d->>'name','scale',d->>'scale',
      'location',d->>'location','timeline',d->>'timeline') else '{}'::jsonb end)
    returning id into eid;
  update quiz_attempts set account_id=p_account,person_id=p_person,
    details=jsonb_build_object('kind',d->>'kind','productInterest',d->>'productInterest','confirmedEvent',eid,'confirmedForm',p_form)
    where ticket=p_ticket;
  return 'DIRECT:'||cid||':'||coalesce(lid::text,'');
end $$;

-- The original six-argument RPC remains restricted to truss tickets.
create or replace function public.tx_confirm(p_ticket uuid, p_account text, p_person text,
  p_channel text, p_connection text, p_email text)
returns text language sql security invoker set search_path = public, pg_temp as $$
  select public.tx_confirm_routed('893ihl',p_ticket,p_account,p_person,p_channel,p_connection,p_email);
$$;

revoke all on function public.tx_confirm_routed(text,uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.tx_confirm_routed(text,uuid,text,text,text,text,text) to service_role;
-- A manager can route a pending event or separate a repeat into its own project.
create or replace function public.tx_route_frame_event(p_event uuid,p_target text,p_actor text)
returns text language plpgsql security invoker set search_path = public, pg_temp as $$
declare e lead_events;
  lid uuid;
  code text;
  owner_id uuid;
  direction text;
begin
  select client_id into strict owner_id from lead_events where id=p_event and event_type in ('truss_contact_confirmed','frame_contact_confirmed','glulam_contact_confirmed','modular_contact_confirmed','general_contact_confirmed');
  perform 1 from clients where id=owner_id and merged_into_client_id is null for update;
  if not found then raise exception 'Invalid owner'; end if;
  select * into strict e from lead_events where id=p_event and client_id=owner_id
    and event_type in ('truss_contact_confirmed','frame_contact_confirmed','glulam_contact_confirmed','modular_contact_confirmed','general_contact_confirmed') for update;
  direction := case when e.event_type='general_contact_confirmed' then 'Інше'
                    when e.event_type='truss_contact_confirmed' then 'Покрівельні ферми з МЗП'
                    when e.event_type='modular_contact_confirmed' then 'Модульні будинки'
                    when e.event_type='glulam_contact_confirmed' then 'Клеєний брус і конструкції' else 'Каркасні будинки' end;
  if p_target='new' and ((e.metadata->>'routing'='repeat' and e.lead_id is not null)
    or (e.metadata->>'routing'='pending' and e.lead_id is null)) then
    code := tx_next_number();
    insert into leads(public_id,client_id,initial_channel,product_interest,product_interest_other,project_title,project_type,scale,location,timeline,source_page,source_cta,landing_page,
      referrer,utm_source,utm_medium,utm_campaign,utm_content,utm_term,gclid,fbclid)
    values(code,owner_id,e.channel,direction,case when direction='Інше' then 'Загальне звернення із сайту' end,
      e.metadata->>'project_title',e.metadata->>'project_type',e.metadata->>'scale',e.metadata->>'location',e.metadata->>'timeline',e.source_page,e.source_cta,e.landing_page,
      e.referrer,e.utm_source,e.utm_medium,e.utm_campaign,e.utm_content,e.utm_term,
      e.metadata->>'gclid',e.metadata->>'fbclid') returning id into lid;
  elsif e.metadata->>'routing'='pending' and e.lead_id is null then
    select id,public_id into strict lid,code from leads where public_id=p_target and client_id=owner_id
      and archived_at is null and (direction='Інше' or product_interest=direction) for update;
  else
    raise exception 'Already routed';
  end if;
  update lead_events set lead_id=lid,metadata=metadata||jsonb_build_object('routing','manual',
    'actor',p_actor,'previous_lead_id',e.lead_id,'routed_at',now()) where id=e.id;
  return code;
end $$;
revoke all on function public.tx_route_frame_event(uuid,text,text) from public,anon,authenticated;
grant execute on function public.tx_route_frame_event(uuid,text,text) to service_role;
revoke all on public.quiz_attempts, public.tx_lead_number from public, anon, authenticated;
grant select,insert,update,delete on public.quiz_attempts to service_role;
grant usage on sequence public.tx_lead_number to service_role;
revoke all on function public.tx_next_number(), public.tx_prepare(uuid,jsonb),
  public.tx_confirm(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.tx_next_number(), public.tx_prepare(uuid,jsonb),
  public.tx_confirm(uuid,text,text,text,text,text) to service_role;
notify pgrst, 'reload schema';
commit;
