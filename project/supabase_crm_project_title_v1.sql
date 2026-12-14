begin;

alter table public.leads
  add column if not exists project_title text;

comment on column public.leads.project_title is
  'Short manager-facing project name used to distinguish multiple deals for one client.';

update public.leads as lead
set project_title = quiz.project_title
from (
  select distinct on (lead_id)
    lead_id,
    nullif(btrim(metadata ->> 'project_title'), '') as project_title
  from public.lead_events
  where event_type = 'quiz_submitted'
    and nullif(btrim(metadata ->> 'project_title'), '') is not null
  order by lead_id, created_at desc
) as quiz
where lead.id = quiz.lead_id
  and nullif(btrim(lead.project_title), '') is null;

commit;
