# Deadlook: plan (draft v0)

Status: **draft, partly decided (see Decisions log).** Research lives in `docs/research/`.

## TLDR

- **What we're building:** a Deadlock player tracker where you paste *anything* that points to a Steam account and land on a themed profile page.
- **Data:** the community **deadlock-api.com** (free, open source, no official Valve API exists). The **Steam Web API** handles vanity URLs and profile summaries.
- **Hard limits we inherit:**
  - Match history is only as complete as deadlock-api's coverage (bot friendship or salt uploads).
  - Rank/MMR is only what Valve exposes per match.
  - Players who opted out return 403.
- **Our edge:**
  - Best-in-class search input.
  - Honesty about coverage.
  - A *real* Deadlock occult-noir/Art Deco look (nobody does this).
  - Fast, web-first, few ads.

## Decisions log

- **2026-12-04, URL trick:**
  - Lookalike/TLD-swap domains are in scope. They are **redirect-only** hosts, e.g. `steamcommunity.gg` → the main site.
  - No domain is chosen yet, so the app must be **domain-agnostic**. A standalone redirect handler accepts `/(id|profiles|user)/x` (plus paste-paths) on any host and forwards to the canonical host, which comes from config.
  - It never serves a form or login.
- **2026-12-04, Scouting:**
  - Show teammate/opponent data **as much as is available and safe to gather**.
  - Benchmark against what competitors show, and fill their gaps.
  - Respect opt-outs (403 / protected accounts).
- **2026-12-04, Tooling:** GitHub Issues as the tracker. Agent config in `CLAUDE.md`.
- **Pending:** stack choice (to be self-hosted on Linux).

## 1. What we can and can't do

| Want | Feasible? | Notes |
|---|---|---|
| Resolve every Steam ID format | **Yes** | Mostly offline math. Vanity names need the Steam API or the XML fallback |
| Search by display name | **Yes, fuzzy** | deadlock-api `steam-search`. Show candidates, since names aren't unique |
| Profile and current rank | **Yes** | `/v1/players/{id}/rank`, plus the badge on each match |
| Full match history | **Partial** | Stored history only, unless the player is bot-friended or salts were ingested. Refetch is limited to 1–5 per hour |
| Match detail (scoreboard, builds, damage) | **Yes when the API has the metadata** | Older matches may have been removed by Valve |
| Rank history graph | **Yes, from match entries** | `ranked_display_badge` + `ranked_delta` per match. Snapshotting to our own DB makes it richer |
| Hero tier lists, item stats | **Yes** | `/v1/analytics/*` |
| Leaderboards | **Yes** | Hourly. Mapping a name to an account is ambiguous |
| Live games | **Probably** | `/v1/matches/active` |
| True hidden MMR | **No** | Only estimates are possible |
| Teammate history Valve hid in-game | **Technically yes (mate-stats)** | Ethically sensitive; Valve removed it on purpose |
| Lookalike Steam domain redirect | **Possible, risky** | See section 3 |
| Our own GC bot pipeline | **Not for MVP** | Fragile, risks Valve action |

## 2. Proposed architecture (to be confirmed)

- **Frontend and server:** Next.js (App Router, React Server Components) + TypeScript + Tailwind. SSR profile pages for SEO and link previews. Deploy on Vercel or Cloudflare.
  - Alternative: TanStack Start, which is what deadlock-api's own site uses.
- **Resolver package (`/lib/steam-id`):** a pure TypeScript module, fully unit-tested (TDD), that parses input into a typed result such as `{kind:'accountId', A}`, `{kind:'vanity', name}` or `{kind:'search', q}`.
- **Data layer:** a typed deadlock-api client generated from its OpenAPI spec (they publish clients) behind our own thin service.
- **Cache:** Redis/KV cache with per-endpoint TTLs (rank 5 min, history 2 min, assets 24 h, analytics 1 h).
- **Database (phase 2):** Postgres for:
  - rank snapshots over time (our moat for history graphs)
  - a resolver cache (vanity name → A)
  - "claimed" profiles via Steam OpenID login
- **Keys:** a deadlock-api API key (Patreon or sponsorship) and a Steam Web API key, both server-side only.

## 3. The "URL trick", staged by risk

1. **Phase 1 (zero risk):** our own domain accepts pasted paths. `deadlook.gg/steamcommunity.com/id/foo`, `deadlook.gg/id/foo`, `deadlook.gg/profiles/7656…` and `deadlook.gg/user/hj-qp` all resolve. Users insert `deadlook.gg/` in front of the URL.
2. **Phase 1b:** a browser bookmarklet or extension button on Steam profiles.
3. **Phase 2 (decided: yes, redirect-only):** a lookalike domain (`steamcommunity.<tld>`, or a one-letter variant) that only redirects.
   - Precedent: Leetify's `steamcommunity.gg`, `steamcommunity.rip`, `.ai`, `.ch`. Those are taken. Still open for Deadlock: UNKNOWN; we'd need to check availability.
   - Risks: phishing flags, Discord link filters, UDRP transfer to Valve. My recommendation: **don't register a typo-squat**. If we do anything, use a TLD swap that only ever redirects and never shows a form.

## 4. Theme direction

- **Look:** occult-noir Art Deco, with green-black smoke, parchment, brass, and amber vs sapphire.
- **Page metaphors:**
  - match = case file
  - home/leaderboard = tabloid front page
  - hero = tarot card
- **Assets:** Google Fonts lookalikes only (no game fonts). Hero and item art through deadlock-api's asset bucket, plus a "not affiliated with Valve" disclaimer.
- Tokens are drafted in `docs/research/04-art-direction-and-legal.md`. Next step: a clickable visual prototype.

## 5. Proposed MVP scope

1. Search box and resolver (all formats + name search) → `/player/{accountId}`.
2. Profile page:
   - header: avatar, name, rank badge, region
   - summary stats
   - hero breakdown
   - recent matches
   - a coverage meter
3. Match page (case file): full scoreboard, builds, damage.
4. Path-paste URL trick.
5. Themed design system, responsive, with Open Graph images for shared links.

**Later:**
- rank history from snapshots
- leaderboards
- hero tier lists
- live games
- claimed profiles
- Discord bot
- browser extension

## 6. Open questions

Answers go here or in chat.

**Product**
1. Who is it for: casual players checking themselves, or teammate/opponent scouting? This decides how prominent mate-stats is.
2. Should teammate/opponent lookup exist at all, given Valve hid it in-game?
3. Must-haves for v1 beyond search, profile and match: leaderboards? tier lists? builds?
4. Should we ever show our own MMR estimate, or only Valve's badge?
5. Monetisation: none, ads, Patreon, or premium? (This affects how safe it is to use Valve assets.)

**Brand and legal**
6. Keep "Deadlook" despite the moderate trademark-confusion risk? Do you already own a domain (deadlook.gg / .com)?
7. URL trick: path-paste only, or do you want a lookalike domain despite the risks?
8. How literal should the theming be: subtle deco accents, or full newspaper/tarot/case-file immersion?

**Tech and ops**
9. Stack: are you OK with Next.js + TypeScript + Tailwind, or do you have a preference? Hosting budget and provider?
10. Will you fund deadlock-api (Patreon or sponsor) for a key, and can you get a Steam Web API key (needs a $5+ account)?
11. Should we build our own DB snapshots (Postgres) from day one, or start stateless (cache only)?
12. Issue tracker for the agent skills (`setup-matt-pocock-skills`): GitHub Issues (recommended) or local markdown? And CLAUDE.md or AGENTS.md?

**Process**
13. Your involvement: should I build a visual prototype next, or start the resolver library (TDD) first?
