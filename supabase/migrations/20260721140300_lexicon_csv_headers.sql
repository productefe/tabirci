-- Applied remotely: rename lexicon columns to exact CSV headers
-- (see also 20260721140000 after rewrite for greenfield)

alter table public.lexicon_turk_islam
  rename column kelime_kavram to "Kelime / Kavram";
alter table public.lexicon_turk_islam
  rename column kisa_geleneksel_anlam to "Kısa Geleneksel Anlam";

drop index if exists public.lexicon_turk_islam_kelime_idx;
create index lexicon_turk_islam_kelime_idx
  on public.lexicon_turk_islam (lower("Kelime / Kavram"));

alter table public.lexicon_mevlana
  rename column sembol_kavram to "Sembol / Kavram";
alter table public.lexicon_mevlana
  rename column ozgul_tasavvufi_anlam to "Özgül Tasavvufî Anlam";

drop index if exists public.lexicon_mevlana_sembol_idx;
create index lexicon_mevlana_sembol_idx
  on public.lexicon_mevlana (lower("Sembol / Kavram"));

alter table public.lexicon_ibn_sina
  rename column sembol_tema to "Sembol / Tema";
alter table public.lexicon_ibn_sina
  rename column ozgul_modern_psikolojik_anlam to "Özgül Modern Psikolojik Anlam";

drop index if exists public.lexicon_ibn_sina_sembol_idx;
create index lexicon_ibn_sina_sembol_idx
  on public.lexicon_ibn_sina (lower("Sembol / Tema"));

alter table public.lexicon_uzak_dogu
  rename column gunluk_sembol_kavram to "Günlük Sembol / Kavram";
alter table public.lexicon_uzak_dogu
  rename column kullanilan_anlayis to "Kullanılan Anlayış";
alter table public.lexicon_uzak_dogu
  rename column ozgul_anlam to "Özgül Anlam";

drop index if exists public.lexicon_uzak_dogu_sembol_idx;
create index lexicon_uzak_dogu_sembol_idx
  on public.lexicon_uzak_dogu (lower("Günlük Sembol / Kavram"));
