-- Lexicon columns match exact Google Sheet / CSV headers for Dashboard import

create table public.lexicon_turk_islam (
  id uuid primary key default gen_random_uuid(),
  "Kelime / Kavram" text not null,
  "Kısa Geleneksel Anlam" text not null
);

create index lexicon_turk_islam_kelime_idx
  on public.lexicon_turk_islam (lower("Kelime / Kavram"));

create table public.lexicon_mevlana (
  id uuid primary key default gen_random_uuid(),
  "Sembol / Kavram" text not null,
  "Özgül Tasavvufî Anlam" text not null
);

create index lexicon_mevlana_sembol_idx
  on public.lexicon_mevlana (lower("Sembol / Kavram"));

create table public.lexicon_ibn_sina (
  id uuid primary key default gen_random_uuid(),
  "Sembol / Tema" text not null,
  "Özgül Modern Psikolojik Anlam" text not null
);

create index lexicon_ibn_sina_sembol_idx
  on public.lexicon_ibn_sina (lower("Sembol / Tema"));

create table public.lexicon_uzak_dogu (
  id uuid primary key default gen_random_uuid(),
  "Günlük Sembol / Kavram" text not null,
  "Kullanılan Anlayış" text not null,
  "Özgül Anlam" text not null
);

create index lexicon_uzak_dogu_sembol_idx
  on public.lexicon_uzak_dogu (lower("Günlük Sembol / Kavram"));

create table public.dream_tradition_analyses (
  id uuid primary key default gen_random_uuid(),
  dream_id uuid not null references public.dreams (id) on delete cascade,
  tradition text not null
    check (tradition in ('turk_islam', 'mevlana', 'ibn_sina', 'uzak_dogu')),
  interpretation_text text not null,
  match_rationale text not null default '',
  matched_terms jsonb not null default '[]'::jsonb,
  model_version text,
  prompt_version text,
  created_at timestamptz not null default now(),
  unique (dream_id, tradition)
);

create index dream_tradition_analyses_dream_id_idx
  on public.dream_tradition_analyses (dream_id);

alter table public.usage_quotas
  add column if not exists tradition_analyses_used integer not null default 0;

alter table public.profiles
  add column if not exists credits_balance integer not null default 0;

alter table public.lexicon_turk_islam enable row level security;
alter table public.lexicon_mevlana enable row level security;
alter table public.lexicon_ibn_sina enable row level security;
alter table public.lexicon_uzak_dogu enable row level security;
alter table public.dream_tradition_analyses enable row level security;

create policy lexicon_turk_islam_select_authenticated
  on public.lexicon_turk_islam for select to authenticated using (true);

create policy lexicon_mevlana_select_authenticated
  on public.lexicon_mevlana for select to authenticated using (true);

create policy lexicon_ibn_sina_select_authenticated
  on public.lexicon_ibn_sina for select to authenticated using (true);

create policy lexicon_uzak_dogu_select_authenticated
  on public.lexicon_uzak_dogu for select to authenticated using (true);

create policy dream_tradition_analyses_select_own
  on public.dream_tradition_analyses for select to authenticated
  using (
    exists (
      select 1 from public.dreams d
      where d.id = dream_id and d.user_id = auth.uid()
    )
  );

create policy dream_tradition_analyses_insert_own
  on public.dream_tradition_analyses for insert to authenticated
  with check (
    exists (
      select 1 from public.dreams d
      where d.id = dream_id and d.user_id = auth.uid()
    )
  );

create policy dream_tradition_analyses_update_own
  on public.dream_tradition_analyses for update to authenticated
  using (
    exists (
      select 1 from public.dreams d
      where d.id = dream_id and d.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.dreams d
      where d.id = dream_id and d.user_id = auth.uid()
    )
  );

create policy dream_tradition_analyses_delete_own
  on public.dream_tradition_analyses for delete to authenticated
  using (
    exists (
      select 1 from public.dreams d
      where d.id = dream_id and d.user_id = auth.uid()
    )
  );
