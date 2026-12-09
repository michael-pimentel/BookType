-- ============================================================================
-- BookType database schema
--
-- Run once on a fresh Supabase project: Dashboard -> SQL Editor -> New query,
-- paste this file, Run. Then run 002_storage.sql the same way.
--
-- Design notes
--   * Every user-facing table has RLS. Tables whose numbers feed the
--     leaderboard (progress, typing_sessions) have NO client write policies:
--     all writes go through SECURITY DEFINER functions that validate input,
--     so a user cannot simply PATCH their own WPM.
--   * Stats are derived from typing_sessions at read time (get_user_stats,
--     get_leaderboard), so there is no denormalised score to drift.
--   * Foreign keys to users point at public.profiles(id) (which itself points
--     at auth.users) so PostgREST can embed profiles in friends queries.
-- ============================================================================

create extension if not exists pg_trgm;

-- ----------------------------------------------------------------------------
-- Shared trigger: keep updated_at fresh
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ============================================================================
-- PROFILES
-- ============================================================================
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  username     text not null,
  display_name text,
  avatar_url   text,
  bio          text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint profiles_username_format check (username ~ '^[A-Za-z0-9_]{3,30}$'),
  constraint profiles_display_name_len check (display_name is null or char_length(display_name) <= 50),
  constraint profiles_bio_len check (bio is null or char_length(bio) <= 300),
  constraint profiles_avatar_len check (avatar_url is null or char_length(avatar_url) <= 500)
);

-- Usernames are unique regardless of case ("Mike" and "mike" collide).
create unique index if not exists profiles_username_lower_idx on public.profiles (lower(username));

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ============================================================================
-- BOOKS
-- ============================================================================
create table if not exists public.books (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  author       text not null,
  content      text not null,
  char_count   integer generated always as (char_length(content)) stored,
  search_text  text generated always as (lower(title || ' ' || author)) stored,
  -- Public books (Gutenberg imports, seeds) are visible to everyone. Books a
  -- user pastes in are private to them.
  is_public    boolean not null default false,
  gutenberg_id integer unique,
  created_by   uuid references public.profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint books_title_len check (char_length(title) between 1 and 200),
  constraint books_author_len check (char_length(author) between 1 and 120),
  constraint books_content_len check (char_length(content) between 1 and 6000000)
);

create index if not exists books_created_by_idx on public.books (created_by);
create index if not exists books_public_title_idx on public.books (is_public, title);
create index if not exists books_search_trgm_idx on public.books using gin (search_text gin_trgm_ops);

create trigger books_set_updated_at
  before update on public.books
  for each row execute function public.set_updated_at();

-- ============================================================================
-- PROGRESS  (one row per user per book)
--   position        = number of characters typed correctly from the start
--   completed       = finished the book at least once
--   times_completed = how many times they reached the end
-- ============================================================================
create table if not exists public.progress (
  user_id         uuid not null references public.profiles(id) on delete cascade,
  book_id         uuid not null references public.books(id) on delete cascade,
  position        integer not null default 0 check (position >= 0),
  completed       boolean not null default false,
  times_completed integer not null default 0 check (times_completed >= 0),
  completed_at    timestamptz,
  started_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (user_id, book_id)
);

create index if not exists progress_book_idx on public.progress (book_id);
create index if not exists progress_user_updated_idx on public.progress (user_id, updated_at desc);

create trigger progress_set_updated_at
  before update on public.progress
  for each row execute function public.set_updated_at();

-- ============================================================================
-- TYPING SESSIONS  (one row per continuous sitting; the client generates the
-- id and re-sends cumulative totals, so saves are idempotent)
--   chars_typed        = net characters advanced (end_position - start_position)
--   keystrokes         = every character key pressed (not backspace)
--   correct_keystrokes = keystrokes that matched the expected character
--   errors             = keystrokes that did not
--   active_ms          = typing time with long pauses removed
-- ============================================================================
create table if not exists public.typing_sessions (
  id                 uuid primary key,
  user_id            uuid not null references public.profiles(id) on delete cascade,
  book_id            uuid references public.books(id) on delete set null,
  start_position     integer not null check (start_position >= 0),
  end_position       integer not null check (end_position >= start_position),
  chars_typed        integer generated always as (end_position - start_position) stored,
  keystrokes         integer not null default 0 check (keystrokes >= 0),
  correct_keystrokes integer not null default 0 check (correct_keystrokes >= 0),
  errors             integer not null default 0 check (errors >= 0),
  active_ms          bigint  not null default 0 check (active_ms >= 0),
  wpm numeric(6, 2) generated always as (
    case when active_ms > 0
      then round(((end_position - start_position) / 5.0) / (active_ms / 60000.0), 2)
      else 0 end
  ) stored,
  accuracy numeric(5, 2) generated always as (
    case when keystrokes > 0
      then round(correct_keystrokes * 100.0 / keystrokes, 2)
      else 100 end
  ) stored,
  started_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint sessions_correct_le_total check (correct_keystrokes <= keystrokes),
  constraint sessions_errors_le_total check (errors <= keystrokes)
);

create index if not exists sessions_user_started_idx on public.typing_sessions (user_id, started_at desc);
create index if not exists sessions_started_idx on public.typing_sessions (started_at desc);
create index if not exists sessions_book_idx on public.typing_sessions (book_id);

-- ============================================================================
-- FRIENDS  (user_id sent the request, friend_id received it)
-- ============================================================================
do $$ begin
  create type public.friend_status as enum ('pending', 'accepted');
exception when duplicate_object then null; end $$;

create table if not exists public.friends (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  friend_id  uuid not null references public.profiles(id) on delete cascade,
  status     public.friend_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friends_no_self check (user_id <> friend_id)
);

-- One relationship per pair, whichever direction it was requested in.
create unique index if not exists friends_pair_idx
  on public.friends (least(user_id, friend_id), greatest(user_id, friend_id));
create index if not exists friends_user_idx on public.friends (user_id, status);
create index if not exists friends_friend_idx on public.friends (friend_id, status);

create trigger friends_set_updated_at
  before update on public.friends
  for each row execute function public.set_updated_at();

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
alter table public.profiles        enable row level security;
alter table public.books           enable row level security;
alter table public.progress        enable row level security;
alter table public.typing_sessions enable row level security;
alter table public.friends         enable row level security;

-- Profiles: public read, owner update. Rows are created by the signup trigger.
create policy "profiles_select_all" on public.profiles
  for select using (true);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Books: public books for everyone, private books for their owner.
-- Users may only create private books; public books are inserted by the
-- server (service role) after importing from Project Gutenberg.
create policy "books_select_visible" on public.books
  for select using (is_public or created_by = auth.uid());
create policy "books_insert_own_private" on public.books
  for insert with check (created_by = auth.uid() and is_public = false and gutenberg_id is null);
create policy "books_delete_own" on public.books
  for delete using (created_by = auth.uid() and is_public = false);

-- Progress & sessions: owner can read. Writes only via functions below.
create policy "progress_select_own" on public.progress
  for select using (user_id = auth.uid());
create policy "sessions_select_own" on public.typing_sessions
  for select using (user_id = auth.uid());

-- Friends
create policy "friends_select_involved" on public.friends
  for select using (auth.uid() in (user_id, friend_id));
create policy "friends_insert_request" on public.friends
  for insert with check (user_id = auth.uid() and status = 'pending');
create policy "friends_update_recipient" on public.friends
  for update using (friend_id = auth.uid()) with check (friend_id = auth.uid());
create policy "friends_delete_involved" on public.friends
  for delete using (auth.uid() in (user_id, friend_id));

-- ============================================================================
-- SIGNUP: create a profile for every new auth user
-- ============================================================================
create or replace function public.make_unique_username(p_base text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_base text;
  v_candidate text;
  v_try int := 0;
begin
  v_base := regexp_replace(coalesce(p_base, ''), '[^A-Za-z0-9_]', '', 'g');
  if char_length(v_base) < 3 then
    v_base := v_base || 'reader';
  end if;
  v_base := left(v_base, 24);
  v_candidate := v_base;

  while exists (select 1 from profiles where lower(username) = lower(v_candidate)) loop
    v_try := v_try + 1;
    v_candidate := left(v_base, 24) || (floor(random() * 9000) + 1000)::int::text;
    if v_try > 20 then
      v_candidate := 'reader' || replace(gen_random_uuid()::text, '-', '');
      v_candidate := left(v_candidate, 30);
    end if;
  end loop;

  return v_candidate;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_username text;
  v_display  text;
  v_avatar   text;
begin
  v_username := public.make_unique_username(
    coalesce(
      nullif(meta->>'username', ''),
      nullif(meta->>'preferred_username', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    )
  );

  v_display := left(coalesce(
    nullif(meta->>'display_name', ''),
    nullif(meta->>'full_name', ''),
    nullif(meta->>'name', ''),
    v_username
  ), 50);

  v_avatar := left(coalesce(nullif(meta->>'avatar_url', ''), nullif(meta->>'picture', '')), 500);

  insert into public.profiles (id, username, display_name, avatar_url)
  values (new.id, v_username, v_display, v_avatar)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts that existed before this schema was applied get a profile too.
insert into public.profiles (id, username, display_name, avatar_url)
select u.id,
       public.make_unique_username(coalesce(nullif(u.raw_user_meta_data->>'username', ''), split_part(coalesce(u.email, ''), '@', 1))),
       left(coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), nullif(u.raw_user_meta_data->>'name', ''), split_part(coalesce(u.email, ''), '@', 1)), 50),
       left(coalesce(nullif(u.raw_user_meta_data->>'avatar_url', ''), nullif(u.raw_user_meta_data->>'picture', '')), 500)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- Lets the signup form check a username before submitting (callable by anon).
create or replace function public.username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_username ~ '^[A-Za-z0-9_]{3,30}$'
     and not exists (select 1 from profiles where lower(username) = lower(p_username));
$$;

-- ============================================================================
-- BOOK TEXT: fetch a slice of a book without shipping the whole thing.
-- SECURITY INVOKER, so RLS on books still applies.
-- Positions are 0-based character offsets (books are normalised to the Basic
-- Multilingual Plane on import, so Postgres and JavaScript agree on length).
-- ============================================================================
create or replace function public.get_book_chunk(p_book_id uuid, p_from integer, p_length integer)
returns text
language sql
stable
set search_path = public
as $$
  select substr(content, greatest(p_from, 0) + 1, least(greatest(p_length, 0), 200000))
  from books
  where id = p_book_id;
$$;

-- ============================================================================
-- RECORD A TYPING SESSION
-- Called by POST /api/sessions with cumulative totals for the session.
-- Validates the numbers, upserts the session and advances progress.
-- ============================================================================
create or replace function public.record_typing_session(
  p_session_id         uuid,
  p_book_id            uuid,
  p_start_position     integer,
  p_end_position       integer,
  p_keystrokes         integer,
  p_correct_keystrokes integer,
  p_errors             integer,
  p_active_ms          bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid        uuid := auth.uid();
  v_char_count integer;
  v_progress   progress%rowtype;
  v_existing   typing_sessions%rowtype;
  v_chars      integer;
  v_new_pos    integer;
  v_just_done  boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select char_count into v_char_count
  from books
  where id = p_book_id and (is_public or created_by = v_uid);
  if v_char_count is null then
    raise exception 'book_not_found' using errcode = 'P0002';
  end if;

  -- Basic sanity
  if p_start_position < 0 or p_end_position < p_start_position or p_end_position > v_char_count
     or p_keystrokes < 0 or p_correct_keystrokes < 0 or p_errors < 0 or p_active_ms < 0
     or p_correct_keystrokes > p_keystrokes or p_errors > p_keystrokes
     or p_active_ms > 86400000 then
    raise exception 'invalid_session' using errcode = '22023';
  end if;

  v_chars := p_end_position - p_start_position;

  -- Every character you advanced needed at least one correct keystroke, and
  -- nobody sustains more than ~400 WPM (30 ms per character). A small
  -- allowance covers the first keystroke, which has no elapsed time.
  if v_chars > p_correct_keystrokes
     or (v_chars > 20 and p_active_ms < (v_chars - 20)::bigint * 30) then
    raise exception 'implausible_session' using errcode = '22023';
  end if;

  select * into v_existing from typing_sessions where id = p_session_id;

  if found then
    if v_existing.user_id <> v_uid or v_existing.book_id is distinct from p_book_id
       or v_existing.start_position <> p_start_position then
      raise exception 'session_mismatch' using errcode = '22023';
    end if;

    -- Totals only grow; ignore late, out-of-order saves.
    update typing_sessions set
      end_position       = greatest(end_position, p_end_position),
      keystrokes         = greatest(keystrokes, p_keystrokes),
      correct_keystrokes = greatest(correct_keystrokes, p_correct_keystrokes),
      errors             = greatest(errors, p_errors),
      active_ms          = greatest(active_ms, p_active_ms),
      updated_at         = now()
    where id = p_session_id;
  else
    -- A new session has to pick up where the saved progress left off.
    select * into v_progress from progress where user_id = v_uid and book_id = p_book_id;
    if coalesce(v_progress.position, 0) <> p_start_position then
      raise exception 'stale_position' using errcode = '40001',
        detail = coalesce(v_progress.position, 0)::text;
    end if;

    insert into typing_sessions (
      id, user_id, book_id, start_position, end_position,
      keystrokes, correct_keystrokes, errors, active_ms
    ) values (
      p_session_id, v_uid, p_book_id, p_start_position, p_end_position,
      p_keystrokes, p_correct_keystrokes, p_errors, p_active_ms
    );
  end if;

  -- Advance progress
  select * into v_progress from progress where user_id = v_uid and book_id = p_book_id for update;

  if not found then
    v_just_done := p_end_position >= v_char_count;
    insert into progress (user_id, book_id, position, completed, times_completed, completed_at)
    values (
      v_uid, p_book_id, p_end_position, v_just_done,
      case when v_just_done then 1 else 0 end,
      case when v_just_done then now() end
    );
    v_new_pos := p_end_position;
  else
    v_new_pos := greatest(v_progress.position, p_end_position);
    v_just_done := v_new_pos >= v_char_count and v_progress.position < v_char_count;
    update progress set
      position        = v_new_pos,
      completed       = completed or v_just_done,
      times_completed = times_completed + case when v_just_done then 1 else 0 end,
      completed_at    = case when v_just_done then now() else completed_at end
    where user_id = v_uid and book_id = p_book_id;
  end if;

  return jsonb_build_object(
    'position', v_new_pos,
    'charCount', v_char_count,
    'justCompleted', v_just_done
  );
end;
$$;

-- Start a book over. Keeps completed / times_completed.
create or replace function public.reset_progress(p_book_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update progress set position = 0 where user_id = auth.uid() and book_id = p_book_id;
end;
$$;

-- ============================================================================
-- STATS
-- Net WPM everywhere = (characters advanced / 5) / active minutes,
-- aggregated as totals (not an average of averages).
-- ============================================================================
create or replace function public.get_user_stats(p_user_id uuid, p_since timestamptz default null)
returns table (
  chars_typed        bigint,
  active_ms          bigint,
  keystrokes         bigint,
  correct_keystrokes bigint,
  sessions           bigint,
  wpm                numeric,
  accuracy           numeric,
  best_wpm           numeric,
  books_completed    bigint,
  books_started      bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with s as (
    select * from typing_sessions
    where user_id = p_user_id and (p_since is null or started_at >= p_since)
  )
  select
    coalesce(sum(s.chars_typed), 0)::bigint,
    coalesce(sum(s.active_ms), 0)::bigint,
    coalesce(sum(s.keystrokes), 0)::bigint,
    coalesce(sum(s.correct_keystrokes), 0)::bigint,
    count(s.id)::bigint,
    case when coalesce(sum(s.active_ms), 0) > 0
      then round((sum(s.chars_typed) / 5.0) / (sum(s.active_ms) / 60000.0), 1) else 0 end,
    case when coalesce(sum(s.keystrokes), 0) > 0
      then round(sum(s.correct_keystrokes) * 100.0 / sum(s.keystrokes), 1) else 100 end,
    -- Best = fastest sitting of at least 50 words, so a 5-second burst doesn't count
    coalesce((select max(wpm) from s where s.chars_typed >= 250), 0),
    (select count(*) from progress p
       where p.user_id = p_user_id and p.completed
         and (p_since is null or p.completed_at >= p_since))::bigint,
    (select count(*) from progress p where p.user_id = p_user_id)::bigint
  from s;
$$;

-- Characters / time per day for the activity chart, in the viewer's time zone.
create or replace function public.get_user_activity(p_user_id uuid, p_days integer default 30, p_tz text default 'UTC')
returns table (day date, chars_typed bigint, active_ms bigint, wpm numeric)
language sql
stable
security definer
set search_path = public
as $$
  with days as (
    select generate_series(
      (now() at time zone p_tz)::date - (least(greatest(p_days, 1), 366) - 1),
      (now() at time zone p_tz)::date,
      interval '1 day'
    )::date as day
  ),
  agg as (
    select (started_at at time zone p_tz)::date as day,
           sum(chars_typed)::bigint as chars_typed,
           sum(active_ms)::bigint as active_ms
    from typing_sessions
    where user_id = p_user_id
      and started_at >= now() - make_interval(days => least(greatest(p_days, 1), 366) + 1)
    group by 1
  )
  select d.day,
         coalesce(a.chars_typed, 0),
         coalesce(a.active_ms, 0),
         case when coalesce(a.active_ms, 0) > 0
           then round((a.chars_typed / 5.0) / (a.active_ms / 60000.0), 1) else 0 end
  from days d left join agg a using (day)
  order by d.day;
$$;

-- Days (in the given time zone) on which the user typed anything, newest first.
-- Used to compute streaks.
create or replace function public.get_user_active_days(p_user_id uuid, p_tz text default 'UTC')
returns table (day date)
language sql
stable
security definer
set search_path = public
as $$
  select distinct (started_at at time zone p_tz)::date as day
  from typing_sessions
  where user_id = p_user_id and chars_typed > 0
  order by 1 desc
  limit 400;
$$;

-- A user's books with per-book stats. Other people's private books are hidden.
create or replace function public.get_user_books(p_user_id uuid)
returns table (
  book_id         uuid,
  title           text,
  author          text,
  char_count      integer,
  "position"      integer,
  completed       boolean,
  times_completed integer,
  updated_at      timestamptz,
  chars_typed     bigint,
  active_ms       bigint,
  wpm             numeric,
  accuracy        numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    b.id, b.title, b.author, b.char_count,
    p.position, p.completed, p.times_completed, p.updated_at,
    coalesce(st.chars_typed, 0), coalesce(st.active_ms, 0),
    case when coalesce(st.active_ms, 0) > 0
      then round((st.chars_typed / 5.0) / (st.active_ms / 60000.0), 1) else 0 end,
    case when coalesce(st.keystrokes, 0) > 0
      then round(st.correct_keystrokes * 100.0 / st.keystrokes, 1) else 100 end
  from progress p
  join books b on b.id = p.book_id
  left join lateral (
    select sum(s.chars_typed)::bigint as chars_typed,
           sum(s.active_ms)::bigint as active_ms,
           sum(s.keystrokes)::bigint as keystrokes,
           sum(s.correct_keystrokes)::bigint as correct_keystrokes
    from typing_sessions s
    where s.user_id = p.user_id and s.book_id = p.book_id
  ) st on true
  where p.user_id = p_user_id
    and (b.is_public or b.created_by = auth.uid())
  order by p.updated_at desc;
$$;

-- ============================================================================
-- LEADERBOARD
--   p_metric : 'words' | 'wpm' | 'books'
--   p_range  : 'week' | 'month' | 'all'
--   WPM rankings need at least 200 words typed in the period.
--   Returns the top p_limit rows plus the caller's own row if outside it.
-- ============================================================================
create or replace function public.get_leaderboard(
  p_metric       text default 'words',
  p_range        text default 'all',
  p_friends_only boolean default false,
  p_limit        integer default 50
)
returns table (
  rank            bigint,
  user_id         uuid,
  username        text,
  display_name    text,
  avatar_url      text,
  words_typed     bigint,
  wpm             numeric,
  accuracy        numeric,
  books_completed bigint,
  active_minutes  bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with params as (
    select case p_range
             when 'week'  then now() - interval '7 days'
             when 'month' then now() - interval '30 days'
             else null end as since
  ),
  scope as (
    select p.id from profiles p
    where not p_friends_only
       or p.id = auth.uid()
       or exists (
         select 1 from friends f
         where f.status = 'accepted'
           and ((f.user_id = auth.uid() and f.friend_id = p.id)
             or (f.friend_id = auth.uid() and f.user_id = p.id))
       )
  ),
  sess as (
    select s.user_id,
           sum(s.chars_typed)::bigint as chars,
           sum(s.active_ms)::bigint as active_ms,
           sum(s.keystrokes)::bigint as keys,
           sum(s.correct_keystrokes)::bigint as correct
    from typing_sessions s, params
    where s.user_id in (select id from scope)
      and (params.since is null or s.started_at >= params.since)
    group by s.user_id
  ),
  done as (
    select pr.user_id, count(*)::bigint as books
    from progress pr, params
    where pr.completed and pr.user_id in (select id from scope)
      and (params.since is null or pr.completed_at >= params.since)
    group by pr.user_id
  ),
  combined as (
    select pf.id as user_id, pf.username, pf.display_name, pf.avatar_url,
           coalesce(sess.chars, 0) / 5 as words_typed,
           case when coalesce(sess.active_ms, 0) > 0
             then round((sess.chars / 5.0) / (sess.active_ms / 60000.0), 1) else 0 end as wpm,
           case when coalesce(sess.keys, 0) > 0
             then round(sess.correct * 100.0 / sess.keys, 1) else 100 end as accuracy,
           coalesce(done.books, 0) as books_completed,
           coalesce(sess.active_ms, 0) / 60000 as active_minutes,
           coalesce(sess.chars, 0) as chars
    from profiles pf
    left join sess on sess.user_id = pf.id
    left join done on done.user_id = pf.id
    where pf.id in (select id from scope)
  ),
  eligible as (
    select * from combined
    where case p_metric
            when 'wpm'   then chars >= 1000
            when 'books' then books_completed > 0
            else chars > 0
          end
  ),
  ranked as (
    select rank() over (
             order by case p_metric
                        when 'wpm'   then wpm
                        when 'books' then books_completed::numeric
                        else words_typed::numeric
                      end desc
           ) as rank,
           e.*
    from eligible e
  )
  select rank, user_id, username, display_name, avatar_url,
         words_typed, wpm, accuracy, books_completed, active_minutes
  from ranked
  where rank <= least(greatest(p_limit, 1), 200) or user_id = auth.uid()
  order by rank, words_typed desc, username
$$;

-- ============================================================================
-- FRIEND INVITES: visiting /invite/<username> and signing up makes you friends
-- ============================================================================
create or replace function public.accept_invite(p_inviter_username text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_inviter profiles%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_inviter from profiles where lower(username) = lower(p_inviter_username);
  if not found or v_inviter.id = v_uid then
    return jsonb_build_object('ok', false);
  end if;

  insert into friends (user_id, friend_id, status)
  values (v_inviter.id, v_uid, 'accepted')
  on conflict ((least(user_id, friend_id)), (greatest(user_id, friend_id)))
  do update set status = 'accepted';

  return jsonb_build_object(
    'ok', true,
    'username', v_inviter.username,
    'displayName', coalesce(v_inviter.display_name, v_inviter.username)
  );
end;
$$;

-- ============================================================================
-- ACCOUNT DELETION: removes the auth user; everything else cascades.
-- ============================================================================
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- ============================================================================
-- FUNCTION PRIVILEGES
-- Postgres grants EXECUTE to PUBLIC by default; tighten that.
-- ============================================================================
revoke execute on function public.make_unique_username(text) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

revoke execute on function public.record_typing_session(uuid, uuid, integer, integer, integer, integer, integer, bigint) from public, anon;
revoke execute on function public.reset_progress(uuid) from public, anon;
revoke execute on function public.accept_invite(text) from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.record_typing_session(uuid, uuid, integer, integer, integer, integer, integer, bigint) to authenticated;
grant execute on function public.reset_progress(uuid) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.delete_my_account() to authenticated;

grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.get_book_chunk(uuid, integer, integer) to anon, authenticated;
grant execute on function public.get_user_stats(uuid, timestamptz) to anon, authenticated;
grant execute on function public.get_user_activity(uuid, integer, text) to anon, authenticated;
grant execute on function public.get_user_active_days(uuid, text) to anon, authenticated;
grant execute on function public.get_user_books(uuid) to anon, authenticated;
grant execute on function public.get_leaderboard(text, text, boolean, integer) to anon, authenticated;
