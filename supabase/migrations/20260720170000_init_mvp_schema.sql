-- Tabirci MVP schema (PRD §3) + RLS + profile trigger + audio storage
-- Applied remotely via Supabase MCP as init_mvp_schema

create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  notification_time time,
  interpretation_preference text not null default 'balanced'
    check (interpretation_preference in ('traditional', 'psychological', 'balanced', 'patterns')),
  timezone text,
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.dreams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  dream_date date not null default ((timezone('utc', now()))::date),
  input_type text not null check (input_type in ('voice', 'text', 'feeling_only')),
  transcript text,
  edited_transcript text,
  title text,
  main_emotion text,
  intensity integer check (intensity is null or (intensity between 1 and 5)),
  clarity integer check (clarity is null or (clarity between 1 and 5)),
  is_nightmare boolean not null default false,
  created_at timestamptz not null default now()
);

create index dreams_user_id_dream_date_idx on public.dreams (user_id, dream_date desc);

create table public.symbols (
  id uuid primary key default gen_random_uuid(),
  symbol text not null,
  variant text,
  family text,
  contexts text[],
  traditional_meaning text,
  polarity text check (polarity in ('positive', 'negative', 'neutral', 'context_dependent')),
  source_name text,
  source_reference text,
  psych_note text
);

create index symbols_symbol_idx on public.symbols (symbol);
create index symbols_family_idx on public.symbols (family);

create table public.dream_symbols (
  id uuid primary key default gen_random_uuid(),
  dream_id uuid not null references public.dreams (id) on delete cascade,
  symbol_id uuid references public.symbols (id) on delete set null,
  original_phrase text,
  context text,
  confidence numeric
);

create index dream_symbols_dream_id_idx on public.dream_symbols (dream_id);

create table public.dream_themes (
  dream_id uuid not null references public.dreams (id) on delete cascade,
  theme text not null,
  confidence numeric,
  primary key (dream_id, theme)
);

create table public.interpretations (
  id uuid primary key default gen_random_uuid(),
  dream_id uuid not null references public.dreams (id) on delete cascade,
  quick_summary text,
  themes text[],
  traditional_interpretation text,
  psychological_interpretation text,
  reflection_question text,
  used_symbol_ids uuid[],
  model_version text,
  prompt_version text,
  created_at timestamptz not null default now()
);

create index interpretations_dream_id_idx on public.interpretations (dream_id);

create table public.usage_quotas (
  user_id uuid not null references public.profiles (id) on delete cascade,
  date date not null,
  interpretations_used integer not null default 0,
  stt_seconds_used integer not null default 0,
  primary key (user_id, date)
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, timezone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data ->> 'timezone', 'Europe/Istanbul')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.dreams enable row level security;
alter table public.symbols enable row level security;
alter table public.dream_symbols enable row level security;
alter table public.dream_themes enable row level security;
alter table public.interpretations enable row level security;
alter table public.usage_quotas enable row level security;

create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);

create policy "dreams_select_own" on public.dreams for select using (auth.uid() = user_id);
create policy "dreams_insert_own" on public.dreams for insert with check (auth.uid() = user_id);
create policy "dreams_update_own" on public.dreams for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "dreams_delete_own" on public.dreams for delete using (auth.uid() = user_id);

create policy "symbols_select_authenticated" on public.symbols for select to authenticated using (true);

create policy "dream_symbols_select_own" on public.dream_symbols for select using (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);
create policy "dream_symbols_insert_own" on public.dream_symbols for insert with check (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);
create policy "dream_symbols_update_own" on public.dream_symbols for update using (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
) with check (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);
create policy "dream_symbols_delete_own" on public.dream_symbols for delete using (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);

create policy "dream_themes_select_own" on public.dream_themes for select using (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);
create policy "dream_themes_insert_own" on public.dream_themes for insert with check (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);
create policy "dream_themes_update_own" on public.dream_themes for update using (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
) with check (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);
create policy "dream_themes_delete_own" on public.dream_themes for delete using (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);

create policy "interpretations_select_own" on public.interpretations for select using (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);
create policy "interpretations_insert_own" on public.interpretations for insert with check (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);
create policy "interpretations_update_own" on public.interpretations for update using (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
) with check (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);
create policy "interpretations_delete_own" on public.interpretations for delete using (
  exists (select 1 from public.dreams d where d.id = dream_id and d.user_id = auth.uid())
);

create policy "usage_quotas_select_own" on public.usage_quotas for select using (auth.uid() = user_id);
create policy "usage_quotas_insert_own" on public.usage_quotas for insert with check (auth.uid() = user_id);
create policy "usage_quotas_update_own" on public.usage_quotas for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'dream-audio',
  'dream-audio',
  false,
  52428800,
  array['audio/mpeg', 'audio/mp4', 'audio/m4a', 'audio/wav', 'audio/webm', 'audio/x-m4a', 'audio/aac']
)
on conflict (id) do nothing;

create policy "dream_audio_select_own" on storage.objects for select using (
  bucket_id = 'dream-audio' and auth.uid()::text = (storage.foldername(name))[1]
);
create policy "dream_audio_insert_own" on storage.objects for insert with check (
  bucket_id = 'dream-audio' and auth.uid()::text = (storage.foldername(name))[1]
);
create policy "dream_audio_update_own" on storage.objects for update using (
  bucket_id = 'dream-audio' and auth.uid()::text = (storage.foldername(name))[1]
) with check (
  bucket_id = 'dream-audio' and auth.uid()::text = (storage.foldername(name))[1]
);
create policy "dream_audio_delete_own" on storage.objects for delete using (
  bucket_id = 'dream-audio' and auth.uid()::text = (storage.foldername(name))[1]
);
