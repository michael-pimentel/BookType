-- ============================================================================
-- 005: Premium memberships, per-key typing stats, streak freezes
-- Safe to run more than once.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- MEMBERSHIPS
-- One row per user who has ever paid. Only the billing webhook (service role)
-- writes here; there are deliberately no insert/update/delete policies, so
-- nobody can make themselves premium from the browser.
-- ----------------------------------------------------------------------------
create table if not exists public.memberships (
  user_id             uuid primary key references public.profiles(id) on delete cascade,
  -- Lemon Squeezy subscription status: on_trial, active, paused, past_due,
  -- unpaid, cancelled, expired (or 'lifetime' for a one-off purchase)
  status              text not null default 'inactive',
  plan                text,             -- monthly | yearly | lifetime
  current_period_end  timestamptz,      -- renews_at / ends_at
  provider            text not null default 'lemonsqueezy',
  customer_id         text,
  subscription_id     text,
  portal_url          text,
  updated_at          timestamptz not null default now()
);

alter table public.memberships enable row level security;
drop policy if exists "memberships_select_own" on public.memberships;
create policy "memberships_select_own" on public.memberships
  for select using (auth.uid() = user_id);

-- Is this user premium right now? (Cancelled subscriptions stay premium until
-- the end of the period they paid for.)
create or replace function public.is_premium(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from memberships m
    where m.user_id = p_user_id
      and (
        m.plan = 'lifetime' and m.status = 'lifetime'
        or (m.status in ('on_trial', 'active', 'past_due', 'cancelled')
            and (m.current_period_end is null or m.current_period_end > now()))
      )
  );
$$;

-- Which of these users are premium (for badges on leaderboards and profiles)
create or replace function public.premium_user_ids(p_ids uuid[])
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select u from unnest(coalesce(p_ids[1:200], '{}'::uuid[])) as u where public.is_premium(u);
$$;

-- ----------------------------------------------------------------------------
-- KEY STATS
-- Per user per day: for each character, how often it was typed right and
-- wrong ({"e": [hits, misses], ...}). Drives the mistake heatmap and drills.
-- ----------------------------------------------------------------------------
create table if not exists public.key_stats (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  day      date not null,
  stats    jsonb not null default '{}'::jsonb,
  primary key (user_id, day)
);

alter table public.key_stats enable row level security;
drop policy if exists "key_stats_select_own" on public.key_stats;
create policy "key_stats_select_own" on public.key_stats
  for select using (auth.uid() = user_id);

-- Add a batch of counts for the signed-in user (today, UTC)
create or replace function public.add_key_stats(p_stats jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_key text;
  v_val jsonb;
  v_hits int;
  v_miss int;
  v_clean jsonb := '{}'::jsonb;
  v_n int := 0;
begin
  if v_uid is null then
    raise exception 'not_signed_in';
  end if;
  if jsonb_typeof(p_stats) <> 'object' then
    raise exception 'bad_stats';
  end if;
  for v_key, v_val in select * from jsonb_each(p_stats) loop
    v_n := v_n + 1;
    exit when v_n > 120;
    continue when char_length(v_key) <> 1 or jsonb_typeof(v_val) <> 'array' or jsonb_array_length(v_val) <> 2;
    begin
      v_hits := least(greatest((v_val->>0)::int, 0), 20000);
      v_miss := least(greatest((v_val->>1)::int, 0), 20000);
    exception when others then
      continue;
    end;
    continue when v_hits = 0 and v_miss = 0;
    v_clean := v_clean || jsonb_build_object(v_key, jsonb_build_array(v_hits, v_miss));
  end loop;

  if v_clean = '{}'::jsonb then
    return;
  end if;

  insert into key_stats as ks (user_id, day, stats)
  values (v_uid, (now() at time zone 'UTC')::date, v_clean)
  on conflict (user_id, day) do update set stats = (
    select coalesce(jsonb_object_agg(k, jsonb_build_array(
      coalesce((ks.stats->k->>0)::int, 0) + coalesce((excluded.stats->k->>0)::int, 0),
      coalesce((ks.stats->k->>1)::int, 0) + coalesce((excluded.stats->k->>1)::int, 0)
    )), '{}'::jsonb)
    from (
      select jsonb_object_keys(ks.stats) as k
      union
      select jsonb_object_keys(excluded.stats)
    ) keys
  );
end;
$$;

-- The signed-in user's counts over the last p_days days, added up
create or replace function public.get_key_stats(p_days integer default 90)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_array(h, m)), '{}'::jsonb)
  from (
    select e.key as k, sum((e.value->>0)::int) as h, sum((e.value->>1)::int) as m
    from key_stats ks, jsonb_each(ks.stats) e
    where ks.user_id = auth.uid()
      and ks.day >= (now() at time zone 'UTC')::date - least(greatest(p_days, 1), 730)
    group by e.key
  ) t;
$$;

-- ----------------------------------------------------------------------------
-- STREAK FREEZES (premium)
-- A frozen day counts as a typing day for streaks. Premium members get two
-- in any 30 days, used automatically to bridge days they missed.
-- ----------------------------------------------------------------------------
create table if not exists public.streak_freezes (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  day         date not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.streak_freezes enable row level security;
drop policy if exists "streak_freezes_select_own" on public.streak_freezes;
create policy "streak_freezes_select_own" on public.streak_freezes
  for select using (auth.uid() = user_id);

-- Freeze the given missed days for the signed-in user. Returns how many were
-- frozen. Only past days in the last week, only premium, at most 2 per 30 days.
create or replace function public.use_streak_freezes(p_days date[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'UTC')::date;
  v_day date;
  v_used int;
  v_done int := 0;
begin
  if v_uid is null or not public.is_premium(v_uid) then
    return 0;
  end if;
  foreach v_day in array coalesce(p_days[1:7], '{}'::date[]) loop
    continue when v_day >= v_today or v_day < v_today - 7;
    select count(*) into v_used from streak_freezes where user_id = v_uid and day > v_today - 30;
    exit when v_used >= 2;
    insert into streak_freezes (user_id, day) values (v_uid, v_day) on conflict do nothing;
    if found then
      v_done := v_done + 1;
    end if;
  end loop;
  return v_done;
end;
$$;

-- Streak days now include frozen days (this function is only used for streaks)
create or replace function public.get_user_active_days(p_user_id uuid, p_tz text default 'UTC')
returns table (day date)
language sql
stable
security definer
set search_path = public
as $$
  select d from (
    select distinct (started_at at time zone p_tz)::date as d
    from typing_sessions
    where user_id = p_user_id and chars_typed > 0
    union
    select f.day from streak_freezes f where f.user_id = p_user_id
  ) t
  order by 1 desc
  limit 400;
$$;

grant execute on function public.is_premium(uuid) to anon, authenticated;
grant execute on function public.premium_user_ids(uuid[]) to anon, authenticated;
grant execute on function public.add_key_stats(jsonb) to authenticated;
grant execute on function public.get_key_stats(integer) to authenticated;
grant execute on function public.use_streak_freezes(date[]) to authenticated;
