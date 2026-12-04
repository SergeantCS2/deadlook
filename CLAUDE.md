# Deadlook

A fan-made Deadlock player tracker: paste any Steam identifier, land on an occult-noir themed profile. Planning lives in `docs/PLAN.md`; research in `docs/research/`.

Not affiliated with or endorsed by Valve. Never use Valve/Deadlock logos or game font files, and never imply official status.

## Working in this repo

- Next.js 16 (App Router, Cache Components). @AGENTS.md: read the bundled docs in `node_modules/next/dist/docs/` before writing Next.js code; APIs differ from older versions (e.g. `proxy.ts` replaces middleware, `params` are Promises).
- Commands: `npm run dev`, `npm test` (vitest), `npm run typecheck`, `npm run lint`, `npm run build`.
- Layout: `src/lib/steam-id` (pure ID parsing, TDD), `src/lib/deadlock-api` (typed client, no framework code), `src/lib/data.ts` (cached server reads), `src/app/go` (universal resolve entry), `src/proxy.ts` (paste-path + lookalike-host redirects).
- The app must work with no keys; `DEADLOCK_API_KEY` / `STEAM_WEB_API_KEY` are optional secrets (see `.env.example`). Never expose them client-side.
- A deadlock-api 403 means the player opted out: show nothing about them.
- Storage: `src/lib/storage` (Drizzle; `repo.ts` holds the PLAN §6 policy, tested on PGlite). Schema change → `npm run db:generate` and commit `drizzle/`. `npm run worker` applies migrations + daily eviction/snapshots. Storage is skipped when `DATABASE_URL` is unset.
- Deploy target: Linux via `docker-compose.yml` (app, Postgres, Valkey, Caddy).

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues on `SergeantCS2/deadlook`. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root (created lazily). See `docs/agents/domain.md`.
