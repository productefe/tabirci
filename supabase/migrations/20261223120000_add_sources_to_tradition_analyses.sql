-- Sources attached by the Edge Function. NULL on analyses saved before this change.
alter table public.dream_tradition_analyses
  add column if not exists sources jsonb;
