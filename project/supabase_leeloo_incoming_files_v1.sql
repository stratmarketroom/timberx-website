alter type public.file_source
  add value if not exists 'leeloo';

begin;

alter table public.lead_files
  alter column lead_id drop not null;

alter table public.lead_files
  add column if not exists source_external_id text;

create unique index if not exists idx_lead_files_source_external_id
on public.lead_files (source, source_external_id)
where source_external_id is not null;

comment on column public.lead_files.lead_id is
  'Optional for client-level incoming files. Manager uploads remain lead-specific.';

comment on column public.lead_files.source_external_id is
  'Stable provider identifier used to prevent duplicate imported attachments.';

commit;
