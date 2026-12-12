-- ============================================================================
-- 006: your place in every chapter, and race results saved to your account
--
--   * progress.chapter_marks: { "<chapter start>": furthest position typed in
--     that chapter }. Filled in as typing sessions are saved, so jumping to
--     another chapter and back picks up where you were, and a chapter typed
--     to its end shows as done.
--   * race_results: every race and timed test a signed-in reader finishes,
--     so race badges and bests follow you between devices (and work with
--     device storage turned off).
--   * get_race_totals(): races, best, flawless races and timed bests.
-- Safe to run more than once.
-- ============================================================================

-- ---- per-chapter places ------------------------------------------------------
alter table public.progress add column if not exists chapter_marks jsonb not null default '{}'::jsonb;

-- Marks for the typed range [p_from, p_to]: each chapter it touches gets the
-- furthest position typed inside it (a chapter typed to its end gets its end).
create or replace function public.bt_chapter_marks(p_marks jsonb, p_chapters jsonb, p_total integer, p_from integer, p_to integer)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  v_marks jsonb := coalesce(p_marks, '{}'::jsonb);
  v_n     integer := coalesce(jsonb_array_length(p_chapters), 0);
  v_i     integer;
  v_start integer;
  v_end   integer;
  v_mark  integer;
  v_key   text;
begin
  if v_n = 0 or p_to <= p_from then
    return v_marks;
  end if;
  for v_i in 0 .. v_n - 1 loop
    v_start := (p_chapters -> v_i ->> 'p')::integer;
    v_end := case when v_i + 1 < v_n then (p_chapters -> (v_i + 1) ->> 'p')::integer else p_total end;
    if v_start is null or v_end is null then
      continue;
    end if;
    -- Typed range overlaps this chapter
    if p_to > v_start and p_from < v_end then
      v_mark := least(p_to, v_end);
      v_key := v_start::text;
      if v_mark > coalesce((v_marks ->> v_key)::integer, 0) then
        v_marks := jsonb_set(v_marks, array[v_key], to_jsonb(v_mark));
      end if;
    end if;
  end loop;
  return v_marks;
end;
$$;

-- After a session is saved, record how far it got in each chapter it touched
create or replace function public.bt_session_chapter_marks()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.book_id is null then
    return new;
  end if;
  update progress p
  set chapter_marks = bt_chapter_marks(p.chapter_marks, b.chapters, b.char_count, new.start_position, new.end_position)
  from books b
  where b.id = new.book_id and p.user_id = new.user_id and p.book_id = new.book_id;
  return new;
end;
$$;

drop trigger if exists typing_sessions_chapter_marks on public.typing_sessions;
create trigger typing_sessions_chapter_marks
  after insert or update of end_position on public.typing_sessions
  for each row execute function public.bt_session_chapter_marks();

-- Fill in marks from sessions already saved (only for rows not filled yet)
do $$
declare
  r record;
begin
  for r in
    select t.user_id, t.book_id, t.start_position, t.end_position
    from typing_sessions t
    join progress p on p.user_id = t.user_id and p.book_id = t.book_id and p.chapter_marks = '{}'::jsonb
    where t.book_id is not null
    order by t.started_at
  loop
    update progress p
    set chapter_marks = bt_chapter_marks(p.chapter_marks, b.chapters, b.char_count, r.start_position, r.end_position)
    from books b
    where b.id = r.book_id and p.user_id = r.user_id and p.book_id = r.book_id;
  end loop;
end $$;

-- ---- race results ------------------------------------------------------------
create table if not exists public.race_results (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('race', 'timed')),
  passage_id  text check (char_length(passage_id) <= 80),
  seconds     integer check (seconds is null or seconds between 5 and 600),
  wpm         numeric(6, 2) not null check (wpm >= 0 and wpm <= 250),
  raw_wpm     numeric(6, 2) check (raw_wpm is null or raw_wpm between 0 and 400),
  accuracy    numeric(5, 2) check (accuracy is null or accuracy between 0 and 100),
  consistency numeric(5, 2) check (consistency is null or consistency between 0 and 100),
  duration_ms integer check (duration_ms is null or duration_ms between 0 and 3600000),
  perfect     boolean not null default false,
  is_daily    boolean not null default false,
  created_at  timestamptz not null default now()
);

create index if not exists race_results_user_idx on public.race_results (user_id, created_at desc);

alter table public.race_results enable row level security;

drop policy if exists "race results: read own" on public.race_results;
create policy "race results: read own" on public.race_results
  for select using (user_id = auth.uid());

drop policy if exists "race results: add own" on public.race_results;
create policy "race results: add own" on public.race_results
  for insert with check (user_id = auth.uid());

grant select, insert on public.race_results to authenticated;

-- Totals for the race page, badges and profile
create or replace function public.get_race_totals()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'races',   count(*) filter (where kind = 'race'),
    'best',    coalesce(round(max(wpm) filter (where kind = 'race')), 0),
    'perfect', count(*) filter (where kind = 'race' and perfect),
    'timed',   coalesce((
      select jsonb_object_agg(seconds::text, best) from (
        select seconds, round(max(wpm)) as best from race_results
        where user_id = auth.uid() and kind = 'timed' and seconds is not null
        group by seconds
      ) t), '{}'::jsonb),
    'dailyBest', coalesce(round(max(wpm) filter (
      where kind = 'race' and is_daily and created_at >= (now() at time zone 'utc')::date)), 0)
  )
  from race_results
  where user_id = auth.uid();
$$;

revoke execute on function public.get_race_totals() from public, anon;
grant execute on function public.get_race_totals() to authenticated;

notify pgrst, 'reload schema';
