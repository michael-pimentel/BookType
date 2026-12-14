-- ============================================================================
-- 007: the book menu (right-click or ⋯ on a book)
--
--   * progress.hidden: "Remove from Continue typing" hides a book from that
--     shelf without losing your place or stats. Typing in it again brings it
--     back.
--   * reset_progress (Start over) also clears your chapter places.
--   * admins + is_admin(): site admins can hide a library book (is_public =
--     false) or delete it for everyone.
-- Safe to run more than once.
-- ============================================================================

-- ---- hide from Continue typing ----------------------------------------------
alter table public.progress add column if not exists hidden boolean not null default false;

create or replace function public.set_book_hidden(p_book_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  update progress set hidden = coalesce(p_hidden, false) where user_id = auth.uid() and book_id = p_book_id;
end;
$$;

revoke execute on function public.set_book_hidden(uuid, boolean) from public, anon;
grant execute on function public.set_book_hidden(uuid, boolean) to authenticated;

-- Typing in a hidden book puts it back on the shelf
create or replace function public.bt_unhide_on_session()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.book_id is not null then
    update progress set hidden = false where user_id = new.user_id and book_id = new.book_id and hidden;
  end if;
  return new;
end;
$$;

drop trigger if exists typing_sessions_unhide on public.typing_sessions;
create trigger typing_sessions_unhide
  after insert on public.typing_sessions
  for each row execute function public.bt_unhide_on_session();

-- ---- Start over also forgets your chapter places ------------------------------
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
  update progress set position = 0, chapter_marks = '{}'::jsonb, hidden = false
  where user_id = auth.uid() and book_id = p_book_id;
end;
$$;

-- ---- admins --------------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- No policies: only the service role and the functions below read it.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- The site owner (by public username)
insert into public.admins (user_id)
select id from public.profiles where username = 'mpimmjc'
on conflict do nothing;

-- Hide a library book from everyone, or show it again
create or replace function public.admin_set_book_public(p_book_id uuid, p_public boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update books set is_public = coalesce(p_public, false) where id = p_book_id;
end;
$$;

-- Delete a book for everyone (readers' progress in it goes too; their typing
-- sessions and stats are kept)
create or replace function public.admin_delete_book(p_book_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  delete from books where id = p_book_id;
end;
$$;

revoke execute on function public.admin_set_book_public(uuid, boolean) from public, anon;
grant execute on function public.admin_set_book_public(uuid, boolean) to authenticated;
revoke execute on function public.admin_delete_book(uuid) from public, anon;
grant execute on function public.admin_delete_book(uuid) to authenticated;

notify pgrst, 'reload schema';
