begin;

alter table clients
  add column if not exists client_type_other text,
  add column if not exists relationship_status text not null default 'regular',
  add column if not exists relationship_status_other text;

alter table leads
  add column if not exists product_interest_other text;

alter table clients
  drop constraint if exists clients_relationship_status_check;

alter table clients
  add constraint clients_relationship_status_check
  check (relationship_status in ('regular', 'returning', 'partner', 'dealer', 'vip', 'other'));

alter table clients
  drop constraint if exists clients_client_type_other_check;

alter table clients
  add constraint clients_client_type_other_check
  check (client_type <> 'other' or nullif(btrim(client_type_other), '') is not null)
  not valid;

alter table clients
  drop constraint if exists clients_relationship_status_other_check;

alter table clients
  add constraint clients_relationship_status_other_check
  check (relationship_status <> 'other' or nullif(btrim(relationship_status_other), '') is not null)
  not valid;

alter table leads
  drop constraint if exists leads_product_interest_other_check;

alter table leads
  add constraint leads_product_interest_other_check
  check (product_interest <> 'Інше' or nullif(btrim(product_interest_other), '') is not null)
  not valid;

commit;
