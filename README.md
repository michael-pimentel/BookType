# BookType

Type out whole books, one sitting at a time. BookType saves your place to the
character, measures your speed and accuracy properly, and puts you on a
leaderboard with your friends.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind · Supabase (Postgres, Auth, Storage) · Vercel

## Features

- **Typing view.** Renders only a window around the caret, so even *War and Peace* stays smooth, and
  loads the text in chunks as you go. Typographic quotes, dashes and accents match their plain
  keys. Paragraph breaks take Enter or Space. Pasting is blocked.
- **Accurate stats** (`src/lib/typing/engine.ts`):
  - **Net WPM** = correctly typed characters ÷ 5 ÷ *active* minutes. Each gap between keys counts
    at most 3 s, so breaks don't drag your speed down.
  - **Accuracy** = correct keystrokes ÷ all keystrokes. A mistake still counts after you fix it.
  - **Recent WPM** covers the last ~10 s of typing.
  - Saved progress stops at the first uncorrected mistake. You can't get more than 8 characters
    past a mistake.
- **Saving.** Each sitting is a `typing_sessions` row. The client re-sends cumulative totals
  (idempotent) a few seconds after you pause, at least every 15 s, and via `sendBeacon` when the
  tab closes.
- **Server validation.** Progress and sessions can only be written through
  `record_typing_session()`, which rejects impossible numbers (for example over ~400 WPM, or more
  progress than correct keystrokes). Leaderboards are computed from sessions, so there is no
  stored score to tamper with.
- **Library:** 130+ seeded classics, search and sort, one-click import of any public-domain
  Project Gutenberg book, and private pasted texts.
- **Leaderboard:** words, speed or books finished, over the past week, past month or all time,
  for everyone or friends only.
- **Profiles:** speed, best sitting, accuracy, words, time, streak, a 30-day activity chart and
  per-book stats.
- **Friends:** search, requests, and invite links (`/invite/<username>`). Signing up through
  someone's link makes you friends automatically.
- **Accounts:** email and password sign-up with username, password reset, optional Google login,
  avatar upload, and account deletion.
- **Guest mode:** anyone can try typing a book before signing up.

## Local setup

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev
```

| Variable | Where |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same page, `anon` key |
| `SUPABASE_SERVICE_ROLE_KEY` | same page, `service_role` key (server-only; used for Gutenberg imports and seeding) |
| `NEXT_PUBLIC_SITE_URL` | optional, e.g. `https://booktype.vercel.app` (used for link previews) |
| `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH` | optional, `true` to show "Continue with Google" once the provider is configured in Supabase |

### Database

In the Supabase SQL editor, run these in order:

1. `supabase/migrations/001_initial_schema.sql`: tables, RLS, functions
2. `supabase/migrations/002_storage.sql`: `avatars` storage bucket

Upgrading a project that has the old (pre-December 2026) schema? Run
`supabase/reset_legacy_schema.sql` first. **It drops the old tables.** Accounts are kept and get
fresh profiles.

Then load the starter books:

```bash
npm run seed:books
```

### Tests

```bash
npm test          # typing engine + text normalisation
npm run typecheck
npm run lint
```

## Deploying (Vercel + Supabase)

1. **Vercel:** set the environment variables above for Production and Preview, then deploy.
2. **Supabase → Authentication → URL Configuration:**
   - Site URL: your production URL
   - Redirect URLs: `https://<your-domain>/auth/callback` (add `http://localhost:3000/auth/callback`
     for local dev, and `https://*-<your-team>.vercel.app/auth/callback` for previews)
3. **Email.** Supabase's built-in mailer only sends a handful of emails per hour, which is not
   enough once friends start signing up. Either:
   - turn off **Authentication → Sign In / Providers → Email → Confirm email** (simplest for a
     friends-only app), or
   - configure custom SMTP (e.g. Resend) under **Authentication → Emails → SMTP Settings**.
4. **Google login (optional):** enable the Google provider in Supabase with your OAuth client
   ID/secret, then set `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true` in Vercel.
5. **Free-tier pausing.** Free Supabase projects pause after a week with no traffic, and the
   site stops working until you press *Resume* in the dashboard.

## Project layout

```
src/
  app/
    api/sessions          save typing sessions (also the sendBeacon target)
    api/gutenberg/*       search + import from Project Gutenberg
    auth/callback         email-link and OAuth callback
    type/[bookId]         typing page (server: loads book slice; client: engine + UI)
    library, leaderboard, profile/[username], friends, settings, invite/[username], login
  lib/
    typing/engine.ts      typing state machine + stats (unit tested)
    text.ts               book text normalisation + character matching (unit tested)
    supabase*.ts          browser / server / service clients
  hooks/useSessionSync.ts batching, retries, beacon on close
  middleware.ts           refreshes Supabase sessions; guards /settings and /friends
supabase/migrations/      schema (RLS, RPCs, leaderboard, storage)
scripts/seed-books.ts     seeds public-domain books
```
