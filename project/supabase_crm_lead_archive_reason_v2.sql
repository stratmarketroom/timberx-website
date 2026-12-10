begin;

alter table leads
  add column if not exists archive_reason text,
  add column if not exists archive_note text;

commit;
