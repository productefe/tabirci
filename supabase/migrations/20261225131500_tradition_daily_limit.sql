-- Daily limits that hold under concurrent requests, and counters the client cannot write.
-- Edge Functions use the service role, so the revoked rights do not affect them.

begin;

-- 1. Counters: users may read their own row, nothing else.
drop policy if exists "usage_quotas_insert_own" on public.usage_quotas;
drop policy if exists "usage_quotas_update_own" on public.usage_quotas;
drop policy if exists "usage_quotas_delete_own" on public.usage_quotas;
revoke all on public.usage_quotas from anon, authenticated;
grant select on public.usage_quotas to authenticated;

-- 2. Credit balance: users may write only the profile columns listed here.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, display_name, timezone, notification_time, interpretation_preference,
  onboarding_completed) on public.profiles to authenticated;
grant update (display_name, timezone, notification_time, interpretation_preference,
  onboarding_completed) on public.profiles to authenticated;

-- 3. Attempts are never given back, unlike tradition_analyses_used.
alter table public.usage_quotas
  add column if not exists tradition_attempts_used integer not null default 0;

-- 4. Readings being written right now: at most one per dream and tradition.
create table public.tradition_analysis_claims (
  dream_id uuid not null references public.dreams (id) on delete cascade,
  tradition text not null
    check (tradition in ('turk_islam', 'mevlana', 'ibn_sina', 'uzak_dogu')),
  user_id uuid not null references public.profiles (id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  quota_date date not null,
  claimed_at timestamptz not null default now(),
  primary key (dream_id, tradition)
);

create index tradition_analysis_claims_user_id_idx
  on public.tradition_analysis_claims (user_id);

alter table public.tradition_analysis_claims enable row level security;
revoke all on public.tradition_analysis_claims from anon, authenticated;
grant select, insert, update, delete on public.tradition_analysis_claims to service_role;

create policy "tradition_analysis_claims_select_own" on public.tradition_analysis_claims
  for select to authenticated using ((select auth.uid()) = user_id);

-- 5. Reserves one reading. Returns {"status": "exists" | "busy" | "limit"} or
--    {"status": "claimed", "token": uuid}.
create function public.claim_tradition_analysis(
  p_user_id uuid,
  p_dream_id uuid,
  p_tradition text,
  p_limit integer,
  p_attempt_limit integer
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_token uuid;
begin
  -- One claim or settlement at a time per user; the statements below see its result.
  perform pg_advisory_xact_lock(hashtextextended('tradition_quota:' || p_user_id::text, 0));

  -- Claims left behind by a crashed request. The reading is given back unless it was saved.
  with expired as (
    delete from public.tradition_analysis_claims c
    where c.user_id = p_user_id and c.claimed_at < now() - interval '3 minutes'
    returning c.dream_id, c.tradition, c.quota_date
  ), refunds as (
    select e.quota_date, count(*)::integer as readings
    from expired e
    where not exists (
      select 1 from public.dream_tradition_analyses a
      where a.dream_id = e.dream_id and a.tradition = e.tradition
        and a.model_version is not null
    )
    group by e.quota_date
  )
  update public.usage_quotas q
  set tradition_analyses_used = greatest(0, q.tradition_analyses_used - r.readings)
  from refunds r
  where q.user_id = p_user_id and q.date = r.quota_date;

  if exists (
    select 1 from public.dream_tradition_analyses a
    where a.dream_id = p_dream_id and a.tradition = p_tradition
  ) then
    return jsonb_build_object('status', 'exists');
  end if;

  if exists (
    select 1 from public.tradition_analysis_claims c
    where c.dream_id = p_dream_id and c.tradition = p_tradition
  ) then
    return jsonb_build_object('status', 'busy');
  end if;

  insert into public.usage_quotas (user_id, date)
  values (p_user_id, v_today)
  on conflict (user_id, date) do nothing;

  update public.usage_quotas q
  set tradition_analyses_used = q.tradition_analyses_used + 1,
      tradition_attempts_used = q.tradition_attempts_used + 1
  where q.user_id = p_user_id and q.date = v_today
    and q.tradition_analyses_used < p_limit
    and q.tradition_attempts_used < p_attempt_limit;
  if not found then
    return jsonb_build_object('status', 'limit');
  end if;

  insert into public.tradition_analysis_claims (dream_id, tradition, user_id, quota_date)
  values (p_dream_id, p_tradition, p_user_id, v_today)
  returning token into v_token;

  return jsonb_build_object('status', 'claimed', 'token', v_token);
end;
$$;

-- 6. Ends a claim; without p_keep the reading is given back, once. The attempt stays counted.
create function public.settle_tradition_analysis(p_token uuid, p_keep boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_date date;
begin
  select c.user_id into v_user_id
  from public.tradition_analysis_claims c where c.token = p_token;
  if not found then return; end if;

  perform pg_advisory_xact_lock(hashtextextended('tradition_quota:' || v_user_id::text, 0));

  delete from public.tradition_analysis_claims c
  where c.token = p_token
  returning c.quota_date into v_date;
  if not found or p_keep then return; end if;

  update public.usage_quotas q
  set tradition_analyses_used = greatest(0, q.tradition_analyses_used - 1)
  where q.user_id = v_user_id and q.date = v_date;
end;
$$;

-- 7. Reserves one voice transcription. Returns the day it was counted on, NULL when full.
create function public.claim_voice_quota(p_user_id uuid, p_seconds integer, p_limit integer)
returns date
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
begin
  insert into public.usage_quotas (user_id, date)
  values (p_user_id, v_today)
  on conflict (user_id, date) do nothing;

  -- The row lock makes parallel requests check the limit one after another.
  update public.usage_quotas q
  set stt_calls_used = q.stt_calls_used + 1,
      stt_seconds_used = q.stt_seconds_used + p_seconds
  where q.user_id = p_user_id and q.date = v_today and q.stt_calls_used < p_limit;
  if not found then return null; end if;
  return v_today;
end;
$$;

create function public.refund_voice_quota(p_user_id uuid, p_date date, p_seconds integer)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.usage_quotas q
  set stt_calls_used = greatest(0, q.stt_calls_used - 1),
      stt_seconds_used = greatest(0, q.stt_seconds_used - p_seconds)
  where q.user_id = p_user_id and q.date = p_date;
$$;

-- 8. Only the Edge Functions may call these.
revoke all on function public.claim_tradition_analysis(uuid, uuid, text, integer, integer)
  from public, anon, authenticated;
revoke all on function public.settle_tradition_analysis(uuid, boolean)
  from public, anon, authenticated;
revoke all on function public.claim_voice_quota(uuid, integer, integer)
  from public, anon, authenticated;
revoke all on function public.refund_voice_quota(uuid, date, integer)
  from public, anon, authenticated;
grant execute on function public.claim_tradition_analysis(uuid, uuid, text, integer, integer)
  to service_role;
grant execute on function public.settle_tradition_analysis(uuid, boolean) to service_role;
grant execute on function public.claim_voice_quota(uuid, integer, integer) to service_role;
grant execute on function public.refund_voice_quota(uuid, date, integer) to service_role;

commit;
