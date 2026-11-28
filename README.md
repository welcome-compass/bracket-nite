# Bracket Nite

A phone-friendly single-elimination bracket app for 2–64 entries, built for groups that play over days from different places and for creators with an audience. Live at [bracketnite.com](https://bracketnite.com).

## Design system

The app uses the modern scorecard design: navy mastheads, serif tournament and entry titles, cobalt controls, and gold winner states. See [DESIGN.md](DESIGN.md) for tokens, components and responsive behavior.

## What it does

- Two modes: **Vote together** (everyone votes on each matchup) and **Make your picks** (the host chooses).
- Each bracket has its own page at `/b/<slug>` with a generated link preview. Sharing uses the phone's share sheet.
- Rounds can close on a timer (every 12 hours to every week), so a bracket can run for weeks without the host.
- Optional predictions: players call the whole bracket before the first result and compete on a leaderboard.
- When a vote closes, everyone sees the reveal, with verdicts such as Upset, Landslide or Decided by one vote.
- Share images: champion card, full bracket, and a personal scorecard for each voter.
- Anyone can copy a bracket to make their own picks or run it with their own group; copies compare with the original.
- Hosts choose Unlisted or Public. Public brackets are indexed and listed at `/brackets`.
- With a Gemini key: draft a bracket from a topic, tidy a pasted list, captions under each contender, an announcer recap and taste profiles.
- With a Resend key: emails when a round opens, before it closes, and when a champion is crowned.

## Architecture

Next.js on Vercel, with a Supabase Postgres database. A bracket's entries, matchups and results are one row in `tournaments` (a `jsonb` column, written conditionally on `revision`). Players live in `participants` and their votes in `votes`, so a vote is one small upsert and large brackets do not contend on the bracket row. Vote counts are frozen onto a matchup when it closes. `events` holds anonymous product analytics and rate-limit counters.

Public responses never include another player's votes, and running totals stay hidden until a matchup closes. Joining a vote needs a sign-in, so each account gets one seat and its votes follow it to any device. Players who joined before that rule keep their seat through a per-bracket HttpOnly cookie whose secret is hashed at rest; there are no rejoin links.

Hosts sign in with their email. Supabase Auth emails a 6-digit code and checks it; the app then sets its own signed, 180-day `bn_host` cookie. Hosts are not database users, and the browser never talks to Supabase.

Link previews and share cards are drawn on request by `next/og` from the bracket's own data (`lib/cards.tsx`). Nothing is stored.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in the Supabase keys and a SESSION_SECRET
npm run dev
```

- `npm test` runs the bracket engine and session tests.
- `npm run test:e2e` drives a running app over HTTP. Start it with `BN_STORE=memory SESSION_SECRET=e2e ADMIN_EMAILS=admin@example.com BN_WIKI_API=http://localhost:3999 npm run dev` first; the memory store needs no Supabase.
- `npm run lint`
- `npm run build` is the production build.

## Environment variables

| Name | Where | Purpose |
| --- | --- | --- |
| `SESSION_SECRET` | Server | Signs the host login cookie. Required. |
| `NEXT_PUBLIC_SUPABASE_URL` | Server | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Server | Anon key. Sends and checks sign-in codes, and confirms the Data API is locked. RLS denies `anon`. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Reads and writes the database. Never in the browser or in git. |
| `GEMINI_API_KEY` | Server only | Optional. Turns on the Gemini features. `GEMINI_MODEL` overrides the model. |
| `RESEND_API_KEY` | Server only | Optional. Turns on round and champion emails. `EMAIL_FROM` overrides the sender. |
| `CRON_SECRET` | Server only | Lets Vercel Cron call `/api/cron`, which closes overdue rounds and sends reminders once a day. |
| `ADMIN_EMAILS` | Server only, optional | Extra accounts allowed into `/admin`, comma-separated. Normally empty: admins are rows in the `admins` table, added in Supabase so addresses stay out of the repository. |

## Supabase

Migrations live in `supabase/migrations` and run in filename order. The Supabase GitHub integration applies new ones when they land on `main`.

Auth settings (dashboard, Authentication):

- Custom SMTP, the same provider as Pill Donkey. The built-in mailer only reaches your own team.
- The Magic Link email template uses `supabase/templates/sign-in-code.html`, with subject `Your Bracket Nite sign-in code`. It shows `{{ .Token }}` and matches the app’s navy, cobalt and gold palette. Apply the same template to Confirm signup if sign-up confirmations are enabled, so new hosts receive the same code email.
- Hosted email templates are managed in Supabase → Authentication → Email Templates. A Vercel deploy or a database migration does not apply this HTML automatically. Keep the hosted template in sync with the versioned file; do not replace the token with a real code.
- Site URL `https://bracketnite.com`.

Check the lock after deploy:

```bash
curl https://bracketnite.com/api/health
```

`anonDataApi` should be `"denied"`.

## Vercel

Import this repo as a Next.js project, set the four env vars for Production (and Preview if you want it), and add `bracketnite.com` under Domains. Pushes to `main` deploy.

## API

The JSON API is `/api`: GET without an ID lists the signed-in person's brackets; GET `?id=<id or slug>` returns one viewer's safe view. POST actions: create, copy, setup, start, settings, watched, close, closeRound, join, vote, predict, notify, profile, recap, event. Host actions enforce ownership server-side; votes require the player's account or bracket cookie. POSTs require a matching Origin. `/api/ai` drafts a bracket and is rate limited. Unlisted brackets are not confidential: anyone with the link can view a started bracket and join a group vote. Guest sessions identify browsers, not verified people.

Sign-in lives at `POST /api/auth/code`, `POST /api/auth/verify` and `POST /api/auth/logout`.
