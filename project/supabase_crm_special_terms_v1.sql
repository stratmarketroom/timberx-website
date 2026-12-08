begin;

alter table leads
  add column if not exists special_terms_value numeric(14, 2),
  add column if not exists special_terms_unit text;

alter table leads
  drop constraint if exists leads_special_terms_pair_check;

alter table leads
  add constraint leads_special_terms_pair_check
  check (
    (special_terms_value is null and special_terms_unit is null)
    or (special_terms_value is not null and special_terms_unit is not null)
  )
  not valid;

alter table leads
  drop constraint if exists leads_special_terms_unit_check;

alter table leads
  add constraint leads_special_terms_unit_check
  check (special_terms_unit is null or special_terms_unit in ('percent', 'UAH', 'EUR', 'USD'))
  not valid;

alter table leads
  drop constraint if exists leads_special_terms_value_check;

alter table leads
  add constraint leads_special_terms_value_check
  check (
    special_terms_value is null
    or (
      special_terms_value >= 0
      and (special_terms_unit <> 'percent' or special_terms_value <= 100)
    )
  )
  not valid;

commit;
