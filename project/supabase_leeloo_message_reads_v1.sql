-- TimberX CRM + Leeloo.ai manager read marker v1
-- Safe additive migration: does not delete or rewrite existing messages.

alter table leeloo_communication_channels
add column if not exists last_seen_at timestamptz;

comment on column leeloo_communication_channels.last_seen_at is
'Last time a TimberX manager intentionally opened this Leeloo chat from CRM.';
