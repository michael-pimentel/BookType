-- ============================================================================
-- 004: book covers and descriptions
--   * books.cover_url: a cover image (copied into the public "covers" bucket)
--   * books.description: a short blurb shown before you start a book
-- Only adds things. Safe to run more than once.
-- ============================================================================

alter table public.books add column if not exists cover_url   text;
alter table public.books add column if not exists description text;

alter table public.books drop constraint if exists books_cover_url_len;
alter table public.books add constraint books_cover_url_len check (cover_url is null or char_length(cover_url) <= 500);
alter table public.books drop constraint if exists books_description_len;
alter table public.books add constraint books_description_len check (description is null or char_length(description) <= 4000);

-- Public bucket for covers. Only the service role (import route, scripts)
-- writes to it; anyone can read.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "covers_public_read" on storage.objects;
create policy "covers_public_read" on storage.objects
  for select using (bucket_id = 'covers');

notify pgrst, 'reload schema';
