begin;

alter table public.leeloo_chat_messages
  alter column lead_id drop not null;

update public.leeloo_chat_messages
set lead_id = null
where lead_id is not null;

update public.integration_webhook_events
set payload = jsonb_set(
  payload,
  '{resolution}',
  coalesce(payload->'resolution', '{}'::jsonb) || jsonb_build_object(
    'status', 'client_linked',
    'resolved_at', now(),
    'resolution_note', 'Chat is stored at client level'
  ),
  true
)
where provider = 'leeloo'
  and lead_id is null
  and payload->'resolution'->>'status' = 'needs_manual_link';

comment on column public.leeloo_chat_messages.lead_id is
  'Optional legacy lead reference. Leeloo chat history belongs to client_id.';

commit;
