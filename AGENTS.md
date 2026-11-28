# AGENTS.md

## Core rule: keep it clean and tidy

This rule governs every other rule here. Leave the repo cleaner than you found it.

- Make small, focused changes. One purpose per commit.
- Delete dead code, stray files, and debug output before committing.
- Never commit secrets or `.env` files. Add new env vars to `.env.example` instead.
- Keep this file short. Add a rule only when it is needed, in the section it belongs to.

## Shipping code

Commit and push directly to `main`. No branches or pull requests.

1. `git pull --rebase origin main`
2. Run `npm run lint` and `npm test`. Fix anything that fails. For changes to the API or pages, also run the end-to-end tests: start `BN_STORE=memory SESSION_SECRET=e2e ADMIN_EMAILS=admin@example.com BN_WIKI_API=http://localhost:3999 npm run dev`, then `SESSION_SECRET=e2e npm run test:e2e`.
3. Commit with a short, clear message.
4. `git push origin main`

Pushes to `main` deploy to bracketnite.com through Vercel, so only push work that is ready.

Database changes go in a new `supabase/migrations/<timestamp>_<name>.sql`, timestamped after the latest one. Supabase applies it automatically when it lands on `main`, so never run it by hand.

## Project notes

Add short, durable facts about the app here as they come up.

- The Data API is locked. Only the server touches the database, with the service role key. New tables get RLS forced on and grants for `service_role` only, like `tournaments`.
- Hosts and players sign in with an emailed 6-digit code (Supabase Auth over custom SMTP). The app keeps its own signed `bn_host` cookie; they are not database users. Joining a vote requires sign-in; only players from before that rule are still recognised by a per-bracket cookie.
- Starter lists live in `lib/starters.ts` and show on `/lists`. One drawn from a published ranking carries exactly one entry in `sources` (never a blend), holds only its top 16 or 32 in published order, and is credited on its card, the create page and the bracket (`basedOn`). Name them neutrally, never after the publication. Do not add lists of quoted dialogue or lyrics.
- A bracket's structure and results are one `jsonb` row, written conditionally on `revision`. Players and their votes live in `participants` and `votes`, so voting never rewrites the bracket row. Vote counts are frozen onto a matchup when it closes.
- All database access goes through `lib/store.ts`. `lib/engine.ts` is pure rules shared by server, browser and tests.
- Gemini, Resend and cron are optional: every feature that needs a missing key hides itself or does nothing.
- Entry pictures are Wikipedia lead images only (`lib/wiki.ts`), stored as a Wikimedia URL and hotlinked. There are no uploads. Comments on a public bracket must pass the Gemini check, so without a key they are off there.
- `/admin` and `/api/admin` open only to a signed-in account listed in the `admins` table (or `ADMIN_EMAILS`); never put admin addresses in the repository. Every admin change is written to `admin_log` and shown on the page. Page views and share events also go to Vercel Analytics.
- Brackets are unlisted unless the host chooses Public. Only public ones are indexed, listed at `/brackets` and in the sitemap.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
