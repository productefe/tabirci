-- Add explicit STT call counter for daily voice quota
alter table public.usage_quotas
  add column if not exists stt_calls_used integer not null default 0;
