-- Nights the user marked "Bu gece rüya görmedim". Kept apart from dreams, so they
-- only ever count towards the streak.
create table public.dreamless_nights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  night_date date not null,
  created_at timestamptz not null default now(),
  unique (user_id, night_date)
);

alter table public.dreamless_nights enable row level security;

-- New tables are not exposed to the API by default; signed-in users get only what the app needs.
revoke all on public.dreamless_nights from anon, authenticated;
grant select, insert, delete on public.dreamless_nights to authenticated;

create policy "dreamless_nights_select_own" on public.dreamless_nights
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "dreamless_nights_insert_own" on public.dreamless_nights
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "dreamless_nights_delete_own" on public.dreamless_nights
  for delete to authenticated
  using ((select auth.uid()) = user_id);
