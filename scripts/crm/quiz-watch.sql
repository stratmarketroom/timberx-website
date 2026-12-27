-- Read only. An unfinished handoff can also mean the visitor left the form.
-- Run before the 24-hour expiry. Never expose contact details or ticket values.
select q.created_at, q.details->>'productInterest' as direction,
       q.details->>'sourceCta' as button,
       nullif(trim(q.details->>'phone'),'') is not null as phone_provided,
       case when w.failed then 'webhook_failed'
            when w.received then 'check_receipt'
            when q.created_at < now()-interval '10 minutes' then 'unconfirmed'
            else 'waiting' end as state
from public.quiz_attempts q
left join lateral (
  select bool_or(status='failed') failed, count(*) > 0 received
  from public.integration_webhook_events
  where provider='leeloo' and created_at >= q.created_at
    and payload #>> '{data,utm_marks,utm_content}' in ('roof_'||q.ticket::text,'txframe_'||q.ticket::text,'txglulam_'||q.ticket::text,'txmod_'||q.ticket::text,'txsite_'||q.ticket::text,'txmail_'||q.ticket::text)
) w on true
where q.lead_id is null and q.account_id is null
order by q.created_at;
