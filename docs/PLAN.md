# Deadlook: plan (draft v1)

Status: **decided for v1 scaffolding.** Research lives in `docs/research/`. Labels: PROVEN / INFERRED / UNKNOWN.

## TLDR

- **What it is:** a Deadlock player tracker. Paste *anything* that points to a Steam account, or hit a redirect-only lookalike Steam domain, and land on a themed profile.
- **Data sources:**
  - The community **deadlock-api.com**: free and open source. No official Valve API exists (PROVEN).
  - The **Steam Web API**: vanity names and profile summaries.
- **Limits we inherit:**
  - Match history is only as complete as deadlock-api's coverage.
  - Rank is only what Valve exposes per match.
  - Opted-out players return 403.
- **Our edge:**
  - The best search input.
  - Honesty about how much data we have.
  - Fuller teammate/opponent scouting, within safe limits.
  - A *real* Deadlock occult-noir Art Deco look; nobody else does this (PROVEN from competitor CSS).
  - Fast, web-first, few ads.
- **Domain-agnostic:** no domain is chosen yet, so the canonical host is a config value (`CANONICAL_HOST`). Below, `<site>` means that host.

## Decisions log

| Date | Decision |
|---|---|
| 2026-12-04 | **URL trick:** lookalike and TLD-swap Steam domains (e.g. `steamcommunity.gg`, or one-letter variants) are in scope as **redirect-only** hosts that forward to `<site>`. Design a standalone redirect handler that works on any host. |
| 2026-12-04 | **Scouting:** show teammate/opponent data "as much as is available, as much as we can gather safely". Benchmark against competitors, fill their gaps, respect opt-outs. |
| 2026-12-04 | **Hosting:** self-hosted on Linux. |
| 2026-12-04 | **Tooling:** GitHub Issues as the issue tracker; agent config in `CLAUDE.md`. |
| 2026-12-04 | **Stack:** Next.js (App Router, standalone Docker) + TypeScript + Tailwind, Postgres + Valkey/Redis, Caddy. Resolver and data client stay framework-free. |
| 2026-12-04 | **v1 scope:** as much as possible, barebones-but-working before polish. No deadline. Includes search, profile, match, scouting, **leaderboards, hero tier lists, builds, live games**. |
| 2026-12-04 | **Rank:** Valve badge only (plus per-match delta and history). No custom MMR estimate in v1. |
| 2026-12-04 | **Monetisation:** none for now. |
| 2026-12-04 | **Name:** keep "Deadlook". Mitigate with a distinct wordmark, a footer disclaimer, and never saying "official". |
| 2026-12-04 | **Theme:** balanced. Deco frames, palette and type, with signature motifs (case-file match, tarot heroes). Data stays scannable. Applied after barebones v1. |
| 2026-12-04 | **Keys:** both a deadlock-api key and a Steam Web API key will come later as secrets (`DEADLOCK_API_KEY`, `STEAM_WEB_API_KEY`). Everything must work keyless: deadlock-api without a key, Steam XML fallback for vanity URLs. |
| 2026-12-04 | **Database:** Postgres from day one, with a **demand-driven storage policy** (§6) to avoid bloat. |
| 2026-12-04 | **Next step:** scaffold + TDD resolver + deadlock-api client + barebones profile. (Done, PR #2.) |
| 2026-12-04 | **Storage thresholds:** evict untracked players after **90 days** unviewed; a player becomes **tracked at 2+ profile views** (kept, rank snapshotted daily). |
| 2026-12-04 | **Storage details:**<br>• A "view" counts once per 30 min; bots/link previews and nonexistent accounts are ignored.<br>• Tracked players unviewed for **180 days** are untracked, but their **rank history is kept forever** (their match rows are trimmed).<br>• Tracked players get **rank + match summaries daily**.<br>• One-off views store the full returned match history (evicted after 90 days / by the cap).<br>• Never-tracked players have a hard cap (`STORAGE_MAX_UNTRACKED_PLAYERS`, default 200k, LRU). |
| 2026-12-04 | **Process:** Claude sets technical priority; asks on product/brand/scope decisions. Technical order: storage layer → profile depth (heroes, scouting, coverage, match page) → breadth (leaderboards, tier lists, builds, live) → theme polish. |

## 1. What we can and can't do

| Want | Feasible? | Notes |
|---|---|---|
| Resolve every Steam ID format | **Yes** | Mostly offline math. Vanity names need the Steam API or the XML fallback (`research/02`) |
| Search by display name | **Yes, fuzzy** | deadlock-api `steam-search`. Show candidates |
| Profile + current rank | **Yes** | `/v1/players/{id}/rank`, plus the badge on each match |
| Full match history | **Partial** | Stored history only, unless the player is bot-friended or salts were ingested. Refetch is 1–5/h |
| Match detail | **When metadata exists** | Older matches may have been removed by Valve |
| Rank history graph | **Yes** | From the per-match badge/delta. Richer with our own snapshots |
| Teammate/opponent stats | **Yes** | `mate-stats`, `enemy-stats`, plus 12-player scoreboards in match metadata |
| Tier lists, items, leaderboards | **Yes** | `/v1/analytics/*`. The leaderboard maps names to accounts ambiguously |
| True hidden MMR | **No** | An estimate at best |
| Lookalike-domain redirect | **Yes (decided)** | Risks are listed in `research/02` §domain-swap. Mitigations in §3 |
| Our own Valve game-coordinator bots | **Not for MVP** | Fragile and risks Valve action |

## 2. Stack: pros and cons (decided: Next.js)

The shared baseline whichever framework wins: TypeScript, Tailwind, a Postgres + Redis/Valkey cache, everything in Docker Compose on a Linux VPS behind Caddy (automatic HTTPS for the main host *and* the redirect domains).

| | **Next.js (App Router)** | **TanStack Start** | **Astro + islands** | **SvelteKit** |
|---|---|---|---|---|
| Server rendering (SEO, link previews) | Yes | Yes | Yes (best for mostly-static pages) | Yes |
| Self-host on Linux | Fine via `next start` / standalone Docker. Some features (image optimisation, ISR cache) behave differently off Vercel and need config | Plain Node/Vite server; nothing tied to one host | Node adapter; simple | Node adapter; simple |
| Ecosystem / hiring | Largest | Small but growing (deadlock-api's own site uses it) | Medium | Medium |
| Data fetching | Server Components; powerful but the caching rules are complex | Type-safe routes and loaders, explicit and predictable | Per-page fetch; weaker for app-like interactivity | Clean `load()` functions |
| Interactive UI (filters, charts, live) | Strong | Strong (React) | Fine only in islands | Strong |
| Learning curve / footguns | Higher (RSC boundaries, caching) | Moderate (newer, still churning) | Low | Low–moderate |
| Long-term risk | Steered by Vercel | Pre-/early-1.0 churn risk | Stable | Stable |

**My recommendation:** Next.js in standalone Docker mode. It has the biggest ecosystem for charts and tables and good server rendering for profile previews, and it runs fine on Linux once we skip the Vercel-only extras. If you prefer predictable, less magic data loading, TanStack Start is the runner-up. Either way, the **resolver and data client are framework-free TypeScript packages**, so the framework choice stays reversible.

**Redirect hosts:** a tiny separate service (or just a Caddy rule plus a small handler). It parses `/(id|profiles|user)/x` and paste-paths, then sends a 301 to `<site>/player/...`. Being standalone means any number of lookalike domains can point at it.

## 3. URL trick design

1. **Paste-path on `<site>`:** `<site>/steamcommunity.com/id/foo`, `<site>/id/foo`, `<site>/profiles/7656…` and `<site>/user/hj-qp` all resolve.
2. **Redirect-only lookalike hosts (decided):** any domain pointed at the redirect service forwards to `<site>`. Domains are still to be picked and checked for availability.
   - Precedent: Leetify (`steamcommunity.gg`) and others for CS2; `.gg`, `.rip`, `.ai` and `.ch` are taken (PROVEN).
   - Mitigations:
     - Never serve HTML, forms or a login on those hosts; send a 301 only.
     - Publish a `security.txt` and an About-page note listing our official domains.
     - Prefer TLD swaps over one-letter typos.
   - Pushback: one-letter *typos* of `steamcommunity.com` look like phishing domains to Safe Browsing and Discord filters and are the easiest UDRP transfers for Valve. They stay in scope per your decision, but I'd buy TLD swaps first and treat typos as expendable.
3. **Later:** a bookmarklet or browser extension button on Steam profiles.

## 4. Theme direction

- **Look:** occult-noir Art Deco, with green-black smoke, parchment, brass, and amber vs sapphire.
- **Page metaphors:**
  - match = case file
  - home/leaderboard = tabloid front page
  - hero = tarot card
- **Assets:** Google Fonts lookalikes only. Hero and item art via deadlock-api's asset bucket. Disclaimer in the footer.
- Tokens: `research/04`. **Next step:** a clickable visual prototype.

## 5. Proposed MVP scope

1. Search box and resolver (all formats + name search) → `<site>/player/{accountId}`.
2. Profile page:
   - header: avatar, name, rank badge, region
   - stats
   - hero breakdown
   - recent matches
   - teammates/opponents
   - coverage meter
3. Match page (case file): 12-player scoreboard, builds, damage.
4. Paste-path URL trick and the redirect service.
5. Themed design system, responsive, Open Graph images.

**Later:**
- rank history snapshots
- leaderboards
- tier lists
- live games
- claimed profiles (Steam OpenID login)
- Discord bot
- extension

## 6. Storage policy (anti-bloat)

Principle: **store only what someone asked for. deadlock-api stays the system of record.** We are a cache plus an archive for *searched* players, not a mirror of 15M profiles.

| Data | Stored when | Kept | Size estimate (INFERRED) |
|---|---|---|---|
| Resolver cache (vanity → accountId) | On lookup | 30 days since last hit | Tiny |
| `players` row (accountId, name, avatar, last_seen, last_viewed) | Profile viewed | Evicted after N days unviewed (e.g. 90) unless "tracked" | ~200 B each |
| `rank_snapshots` (accountId, badge, ts) | Profile viewed or refreshed; tracked players polled daily | Forever, deduped (write only on change) | ~40 B each |
| `player_matches` summary rows (KDA, hero, result, badge) | Fetched for a viewed player | Forever for tracked players. Otherwise evicted with the player | ~150 B each → 1k players × 500 matches ≈ 75 MB |
| Full match metadata (scoreboard, builds) | **Not stored.** Fetched on demand and cached in Valkey with a TTL | Hours | Valkey memory cap with LRU eviction |
| Analytics, tier lists, leaderboards | Never in Postgres | Valkey TTL 10–60 min | Small |

- **"Tracked"** means 2+ visits at least 30 min apart, or (later) a claimed profile. Tracked players unviewed for 180 days revert to untracked; rank history is kept.
- **Opt-outs:** a 403 from deadlock-api means we purge any stored data for that account.
- **Ops:** monitor disk with a nightly eviction job and a hard row cap.

## 7. Open questions

**Product**
1. Do you want a deeper scouting benchmark? Several competitor sites blocked our fetches (`research/03`). A manual look, or screenshots from you, would fill those gaps.

