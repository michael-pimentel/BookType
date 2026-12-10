-- ============================================================================
-- 003: word skipping, chapters, genres and popularity
--   * typing_sessions.skipped_chars: words skipped with Tab. They move your
--     position forward but don't count as typed characters, so chars_typed
--     and wpm now exclude them.
--   * books.chapters: [{ "t": title, "p": position }] detected on import, so
--     you can jump to a chapter and skip the front matter.
--   * books.genres / books.downloads: from Project Gutenberg, for browsing
--     and recommendations.
--   * set_book_position(): jump to a chapter.
-- Safe to run more than once.
-- ============================================================================

-- ---- typing_sessions.skipped_chars ------------------------------------------
alter table public.typing_sessions
  add column if not exists skipped_chars integer not null default 0 check (skipped_chars >= 0);

do $$ begin
  -- Rebuild the generated columns so they subtract skipped characters.
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'typing_sessions'
      and column_name = 'chars_typed' and generation_expression like '%skipped_chars%'
  ) then
    alter table public.typing_sessions drop column chars_typed, drop column wpm;
    alter table public.typing_sessions
      add column chars_typed integer generated always as (end_position - start_position - skipped_chars) stored,
      add column wpm numeric(6, 2) generated always as (
        case when active_ms > 0
          then round(((end_position - start_position - skipped_chars) / 5.0) / (active_ms / 60000.0), 2)
          else 0 end
      ) stored;
  end if;
end $$;

alter table public.typing_sessions drop constraint if exists sessions_skipped_le_advanced;
alter table public.typing_sessions
  add constraint sessions_skipped_le_advanced check (skipped_chars <= end_position - start_position);

-- ---- books: chapters, genres, downloads -----------------------------------------
alter table public.books add column if not exists chapters  jsonb   not null default '[]'::jsonb;
alter table public.books add column if not exists genres    text[]  not null default '{}';
alter table public.books add column if not exists downloads integer not null default 0;
alter table public.books add column if not exists chapter_count integer
  generated always as (jsonb_array_length(chapters)) stored;

alter table public.books drop constraint if exists books_chapters_array;
alter table public.books add constraint books_chapters_array
  check (jsonb_typeof(chapters) = 'array' and jsonb_array_length(chapters) <= 2000);
alter table public.books drop constraint if exists books_genres_len;
alter table public.books add constraint books_genres_len check (cardinality(genres) <= 12);

create index if not exists books_genres_idx on public.books using gin (genres);
create index if not exists books_public_downloads_idx on public.books (is_public, downloads desc);
create index if not exists books_public_length_idx on public.books (is_public, char_count);

-- ---- record_typing_session with skipped characters --------------------------------
drop function if exists public.record_typing_session(uuid, uuid, integer, integer, integer, integer, integer, bigint);

create or replace function public.record_typing_session(
  p_session_id         uuid,
  p_book_id            uuid,
  p_start_position     integer,
  p_end_position       integer,
  p_keystrokes         integer,
  p_correct_keystrokes integer,
  p_errors             integer,
  p_active_ms          bigint,
  p_skipped_chars      integer default 0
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
     or p_active_ms > 86400000
     or p_skipped_chars < 0 or p_skipped_chars > p_end_position - p_start_position then
    raise exception 'invalid_session' using errcode = '22023';
  end if;

  -- Characters actually typed; words skipped with Tab don't count.
  v_chars := p_end_position - p_start_position - p_skipped_chars;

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
      skipped_chars      = greatest(skipped_chars, p_skipped_chars),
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
      keystrokes, correct_keystrokes, errors, active_ms, skipped_chars
    ) values (
      p_session_id, v_uid, p_book_id, p_start_position, p_end_position,
      p_keystrokes, p_correct_keystrokes, p_errors, p_active_ms, p_skipped_chars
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

-- ---- jump to a position (chapter picker / skip front matter) -----------------
-- Moves your saved position without recording any typing, so nothing is
-- added to your stats. Typing after the jump starts a new session there.
create or replace function public.set_book_position(p_book_id uuid, p_position integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid        uuid := auth.uid();
  v_char_count integer;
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

  if p_position is null or p_position < 0 or p_position >= v_char_count then
    raise exception 'invalid_position' using errcode = '22023';
  end if;

  insert into progress (user_id, book_id, position)
  values (v_uid, p_book_id, p_position)
  on conflict (user_id, book_id) do update set position = excluded.position;

  return p_position;
end;
$$;

revoke execute on function public.record_typing_session(uuid, uuid, integer, integer, integer, integer, integer, bigint, integer) from public, anon;
grant execute on function public.record_typing_session(uuid, uuid, integer, integer, integer, integer, integer, bigint, integer) to authenticated;
revoke execute on function public.set_book_position(uuid, integer) from public, anon;
grant execute on function public.set_book_position(uuid, integer) to authenticated;

notify pgrst, 'reload schema';
