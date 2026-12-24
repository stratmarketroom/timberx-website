-- Local PGlite only. CRM schema subset 2026-12-24. No production rows.;
create role anon;
create role authenticated;
create role service_role bypassrls;
create type client_type as enum ('developer','builder','general_contractor','community','architect','private_client','business','other','unknown');
create type contact_type as enum ('phone','email','telegram','viber','whatsapp');
create type lead_channel as enum ('site','telegram','viber','phone','email','whatsapp','admin','leeloo');
create type lead_priority as enum ('hot','warm','cold');
create type lead_status as enum ('new','in_progress','qualified','proposal_sent','won','lost','no_response','spam');
create table client_contacts (id uuid not null default gen_random_uuid(),
  client_id uuid not null,
  contact_type contact_type not null,
  contact_value text not null,
  label text,
  is_primary boolean not null default false,
  verified_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  hidden_at timestamp with time zone);
grant SELECT, UPDATE, INSERT, DELETE on client_contacts to service_role;
alter table client_contacts enable row level security;
create table clients (id uuid not null default gen_random_uuid(),
  public_id text not null,
  name text,
  company text,
  client_type client_type not null default 'unknown'::client_type,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  client_type_other text,
  relationship_status text not null default 'regular'::text,
  relationship_status_other text,
  merged_into_client_id uuid,
  merged_at timestamp with time zone,
  merged_by text);
grant SELECT, UPDATE, INSERT, DELETE on clients to service_role;
alter table clients enable row level security;
create table integration_webhook_events (id uuid not null default gen_random_uuid(),
  provider text not null,
  event_type text not null,
  dedupe_key text not null,
  client_id uuid,
  lead_id uuid,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'processing'::text,
  last_error text,
  processed_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now());
grant SELECT, UPDATE, INSERT, DELETE on integration_webhook_events to service_role;
alter table integration_webhook_events enable row level security;
create table lead_events (id uuid not null default gen_random_uuid(),
  client_id uuid,
  lead_id uuid,
  event_type text not null,
  channel lead_channel not null default 'site'::lead_channel,
  source_page text,
  source_cta text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  referrer text,
  landing_page text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamp with time zone not null default now(),
  utm_term text);
grant SELECT, UPDATE, INSERT, DELETE on lead_events to service_role;
alter table lead_events enable row level security;
create table leads (id uuid not null default gen_random_uuid(),
  public_id text not null,
  client_id uuid not null,
  source_page text,
  source_cta text,
  initial_channel lead_channel not null default 'site'::lead_channel,
  product_interest text,
  project_type text,
  scale text,
  location text,
  timeline text,
  status lead_status not null default 'new'::lead_status,
  priority lead_priority not null default 'warm'::lead_priority,
  assigned_to uuid,
  assigned_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  proposal_amount numeric(14,2),
  proposal_currency text,
  won_amount numeric(14,2),
  won_currency text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_term text,
  utm_content text,
  gclid text,
  fbclid text,
  referrer text,
  landing_page text,
  product_interest_other text,
  special_terms_value numeric(14,2),
  special_terms_unit text,
  archived_at timestamp with time zone,
  archived_by text,
  archive_reason text,
  archive_note text,
  project_title text);
grant SELECT, UPDATE, INSERT, DELETE on leads to service_role;
alter table leads enable row level security;
create table leeloo_communication_channels (id uuid not null default gen_random_uuid(),
  client_id uuid not null,
  account_id text not null,
  person_id text not null,
  communication_channel_id text not null,
  channel_type text,
  display_name text,
  is_primary boolean not null default false,
  last_synced_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  last_seen_at timestamp with time zone);
grant SELECT, UPDATE, INSERT, DELETE on leeloo_communication_channels to service_role;
alter table leeloo_communication_channels enable row level security;
alter table client_contacts add constraint client_contacts_contact_type_contact_value_key UNIQUE (contact_type, contact_value);
alter table client_contacts add constraint client_contacts_pkey PRIMARY KEY (id);
alter table clients add constraint clients_client_type_other_check CHECK (((client_type <> 'other'::client_type) OR (NULLIF(btrim(client_type_other), ''::text) IS NOT NULL))) NOT VALID;
alter table clients add constraint clients_not_merged_into_self CHECK (((merged_into_client_id IS NULL) OR (merged_into_client_id <> id)));
alter table clients add constraint clients_pkey PRIMARY KEY (id);
alter table clients add constraint clients_public_id_key UNIQUE (public_id);
alter table clients add constraint clients_relationship_status_check CHECK ((relationship_status = ANY (ARRAY['regular'::text, 'returning'::text, 'partner'::text, 'dealer'::text, 'vip'::text, 'other'::text])));
alter table clients add constraint clients_relationship_status_other_check CHECK (((relationship_status <> 'other'::text) OR (NULLIF(btrim(relationship_status_other), ''::text) IS NOT NULL))) NOT VALID;
alter table integration_webhook_events add constraint integration_webhook_events_dedupe_key_key UNIQUE (dedupe_key);
alter table integration_webhook_events add constraint integration_webhook_events_pkey PRIMARY KEY (id);
alter table integration_webhook_events add constraint integration_webhook_events_provider_check CHECK ((provider = 'leeloo'::text));
alter table integration_webhook_events add constraint integration_webhook_events_status_check CHECK ((status = ANY (ARRAY['processing'::text, 'processed'::text, 'failed'::text, 'ignored'::text])));
alter table lead_events add constraint lead_events_pkey PRIMARY KEY (id);
alter table leads add constraint leads_pkey PRIMARY KEY (id);
alter table leads add constraint leads_product_interest_other_check CHECK (((product_interest <> 'Інше'::text) OR (NULLIF(btrim(product_interest_other), ''::text) IS NOT NULL))) NOT VALID;
alter table leads add constraint leads_proposal_currency_check CHECK (((proposal_currency IS NULL) OR (proposal_currency = ANY (ARRAY['UAH'::text, 'EUR'::text, 'USD'::text]))));
alter table leads add constraint leads_public_id_key UNIQUE (public_id);
alter table leads add constraint leads_special_terms_pair_check CHECK ((((special_terms_value IS NULL) AND (special_terms_unit IS NULL)) OR ((special_terms_value IS NOT NULL) AND (special_terms_unit IS NOT NULL)))) NOT VALID;
alter table leads add constraint leads_special_terms_unit_check CHECK (((special_terms_unit IS NULL) OR (special_terms_unit = ANY (ARRAY['percent'::text, 'UAH'::text, 'EUR'::text, 'USD'::text])))) NOT VALID;
alter table leads add constraint leads_special_terms_value_check CHECK (((special_terms_value IS NULL) OR ((special_terms_value >= (0)::numeric) AND ((special_terms_unit <> 'percent'::text) OR (special_terms_value <= (100)::numeric))))) NOT VALID;
alter table leads add constraint leads_won_currency_check CHECK (((won_currency IS NULL) OR (won_currency = ANY (ARRAY['UAH'::text, 'EUR'::text, 'USD'::text]))));
alter table leeloo_communication_channels add constraint leeloo_communication_channels_account_id_key UNIQUE (account_id);
alter table leeloo_communication_channels add constraint leeloo_communication_channels_pkey PRIMARY KEY (id);
alter table client_contacts add constraint client_contacts_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
alter table clients add constraint clients_merged_into_client_id_fkey FOREIGN KEY (merged_into_client_id) REFERENCES clients(id) ON DELETE RESTRICT;
alter table integration_webhook_events add constraint integration_webhook_events_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL;
alter table integration_webhook_events add constraint integration_webhook_events_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL;
alter table lead_events add constraint lead_events_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL;
alter table lead_events add constraint lead_events_lead_id_fkey FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL;
alter table leads add constraint leads_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE RESTRICT;
alter table leeloo_communication_channels add constraint leeloo_communication_channels_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX idx_leeloo_channels_primary_client ON public.leeloo_communication_channels USING btree (client_id, account_id) WHERE is_primary;
-- Empty dependencies for the merge and document triggers. Only these columns are referenced.
create table crm_message_attempts(client_id uuid, completed_at timestamptz);
create table lead_files(id uuid,lead_id uuid,client_id uuid);
CREATE OR REPLACE FUNCTION public.crm_contact_key(t text, v text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select case when t='phone' then regexp_replace(regexp_replace(v,'[^0-9]','','g'), '^(0[0-9]{9})$', '38\1')
 else lower(btrim(v)) end
$function$;
CREATE OR REPLACE FUNCTION public.guard_contact_import()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
begin
 if new.contact_type in ('email','phone') then
  perform 1 from public.clients where id=new.client_id for update;
  if exists(select from public.client_contacts c where c.client_id=new.client_id and c.contact_type=new.contact_type
    and c.hidden_at is not null and public.crm_contact_key(c.contact_type::text,c.contact_value)=public.crm_contact_key(new.contact_type::text,new.contact_value))
  then return null; end if;
 end if;
 return new;
end $function$;
CREATE OR REPLACE FUNCTION public.guard_pending_merge()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
begin
 if exists(select from public.crm_message_attempts where client_id in (old.id,new.merged_into_client_id)
      and completed_at is null) then raise exception 'pending delivery'; end if;
 return new;
end $function$;
CREATE OR REPLACE FUNCTION public.lock_bundle_files()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare n integer;
begin
 perform 1 from public.lead_files f where f.client_id=new.client_id
 and (f.lead_id=new.lead_id or f.lead_id is null)
 and f.id in (select (x->>'id')::uuid from jsonb_array_elements(new.metadata->'files') x)
 order by f.id for update;
 get diagnostics n=row_count;
 if n=0 or n<>jsonb_array_length(new.metadata->'files') then raise exception 'missing bundle files'; end if;
 return new;
end $function$;
CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;
CREATE TRIGGER crm_guard_import BEFORE INSERT ON public.client_contacts FOR EACH ROW EXECUTE FUNCTION guard_contact_import();
CREATE TRIGGER guard_pending_merge BEFORE UPDATE OF merged_into_client_id ON public.clients FOR EACH ROW WHEN (((new.merged_into_client_id IS NOT NULL) AND (old.merged_into_client_id IS DISTINCT FROM new.merged_into_client_id))) EXECUTE FUNCTION guard_pending_merge();
CREATE TRIGGER set_clients_updated_at BEFORE UPDATE ON public.clients FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_integration_webhook_events_updated_at BEFORE UPDATE ON public.integration_webhook_events FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER lock_bundle_files BEFORE INSERT ON public.lead_events FOR EACH ROW WHEN ((new.event_type = 'document_bundle'::text)) EXECUTE FUNCTION lock_bundle_files();
CREATE TRIGGER set_leads_updated_at BEFORE UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_leeloo_channels_updated_at BEFORE UPDATE ON public.leeloo_communication_channels FOR EACH ROW EXECUTE FUNCTION set_updated_at();
