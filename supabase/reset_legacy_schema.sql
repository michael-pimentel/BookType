-- ============================================================================
-- ONE-OFF: remove the pre-2026-12 BookType schema so 001_initial_schema.sql
-- can be applied to an existing project. Not needed on a brand-new project.
--
-- DESTRUCTIVE: drops every BookType table in the public schema (books,
-- progress, profiles, friends, leaderboard, achievements, typing_sessions).
-- auth.users (accounts) is left alone; 001 recreates their profiles.
-- ============================================================================

drop trigger if exists on_auth_user_created on auth.users;

drop table if exists public.achievements    cascade;
drop table if exists public.leaderboard     cascade;
drop table if exists public.typing_sessions cascade;
drop table if exists public.friends         cascade;
drop table if exists public.progress        cascade;
drop table if exists public.books           cascade;
drop table if exists public.profiles        cascade;

drop type if exists public.achievement_type cascade;
drop type if exists public.friend_status    cascade;

drop function if exists public.handle_new_user()          cascade;
drop function if exists public.handle_new_profile()       cascade;
drop function if exists public.update_updated_at_column() cascade;
drop function if exists public.update_last_login()        cascade;
drop function if exists public.calculate_overall_score()  cascade;
drop function if exists public.get_user_rank(uuid)        cascade;
drop function if exists public.are_friends(uuid, uuid)    cascade;
