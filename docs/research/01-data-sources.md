# Data sources for a Deadlock tracker

Researched 2026-12-04. Labels: **PROVEN** (cited or live-tested), **INFERRED**, **UNKNOWN**.

## TLDR

- **No official Valve Deadlock API.** Everyone builds on the community **deadlock-api.com**. It is free, MIT-licensed, and has an OpenAPI spec at `https://api.deadlock-api.com/openapi.json`. The response shapes below were confirmed with live calls. PROVEN
- **The biggest limitation:** fresh, complete match history needs one of two things. Either the player is friends with a deadlock-api Steam bot, or someone uploads match salts (the keys that unlock a match's data). Without either, you only get matches the API has already discovered. PROVEN
- **Opt-outs:** players can ask for deletion, and their account then returns 403 ("protected"). PROVEN

## deadlock-api.com: key endpoints

`account_id` is the **32-bit account ID**, which the API's docs call "SteamID3". PROVEN

| Endpoint | Returns | Limits |
|---|---|---|
| `GET /v1/players/{id}/match-history?force_refetch=` | Per-match entries: hero, KDA, net worth, last hits, result, `ranked_display_badge`, `ranked_delta`, calibration, demotion protection, abandoned time | Stored: 100 req/s per IP. Bot-friend refresh: 10/h per IP, 300/h with a key, 1500/h globally. `force_refetch`: 1/h per IP, 5/h with a key |
| `GET /v1/players/{id}/rank` | `{badge, rank, subrank, last_match}`. All zeros means unranked or in placements | Batch version `/v1/players/rank?account_ids=`: 10k/min |
| `GET /v1/players/hero-stats?account_ids=` | Per-hero matches, wins, KDA, damage per minute, accuracy, MVP counts | ClickHouse budget |
| `GET /v1/players/{id}/mate-stats`, `/enemy-stats`, `/region` | Teammate, enemy and region aggregates | |
| `GET /v1/players/steam-search?search_query=` | Fuzzy search on persona name or account_id: avatar, profileurl, matches in the last 30 days, last team average badge | 100 req/s |
| `GET /v1/players/steam?account_ids=&refresh=` | Batch Steam profiles | refresh: 100 ids, 3 req/min |
| `GET /v1/leaderboard/{region}[/{hero_id}]` | `{entries:[{account_name, possible_account_ids[], rank, top_hero_ids}]}`. Valve updates hourly; entries are keyed by **name**, so account mapping is ambiguous | |
| `GET /v1/matches/{id}/metadata` | Full parsed match: damage matrix, builds, bans | |
| `GET /v1/matches/{id}/salts` | Salts, demo_url, metadata_url | Fetch from Steam: 3/h |
| `/v1/matches/active`, live broadcast | Live games | |
| `/v1/analytics/*` (~26 endpoints) | Hero/item stats, counters, synergy, badge distribution | 26 GB/min per IP; 104 GB/min with a key |
| `/v1/assets/heroes, items, ranks, ranked-seasons, map, accolades` | Game assets. Images are on `assets-bucket.deadlock-api.com` | |
| `/v1/players/{id}/ingest-status` | Whether the player's data is actively being ingested | |
| `data.deadlock-api.com` | Hourly DuckDB/parquet data dumps | |

### Auth, cost, health

- The API key is optional (`X-API-KEY` header). A key raises limits and gives queue priority. Overload returns 503 with `Retry-After`; slow queries return 504. PROVEN
- Scale: ~393k matches fetched per day, ~40M player-match rows, ~15.8M Steam profiles. PROVEN (`/v1/info`)
- Funded by Patreon (from $1.50/mo, which also buys "prioritized data fetching" for the patron's own account) and sponsors (Statlocker, Mobalytics). Infrastructure costs about $200/mo. PROVEN
- Data collection: Steam bot accounts talk to Valve's game coordinator (GC). Volunteers run ingest tools that read the Steam httpcache and game memory (read-only) to upload salts. Third parties can submit salts via `POST /v1/matches/salts`. PROVEN
- Formal terms of service: **UNKNOWN** (`/terms` returns 404). There is a privacy and deletion page at deadlock-api.com/data-privacy.

## Steam Web API

- 100,000 calls/day per key. You may not imply Valve endorsement. Pages that use Steam data must show Valve attribution with links that are not `nofollow`. Valve can revoke keys. PROVEN (steamcommunity.com/dev/apiterms)
- `ResolveVanityURL` (vanity name to id64) and `GetPlayerSummaries` (up to 100 ids per call) need a key. The key needs a non-limited Steam account (one that has spent $5). PROVEN for the key requirement; INFERRED for the $5 rule.

## Competitors' data sources

- Statlocker: "the public Deadlock API" plus decoded replays plus its companion app. PROVEN
- Deadlock Labs: the public Deadlock API plus the game coordinator. PROVEN (snippet)
- Tracklock: Valve rate-limited it in Sept 2024, during the playtest. PROVEN

## Ranked context

- A separate ranked queue arrived on 2026-07-30. Beta Season 2 (soft reset) started on 2026-11-05. There are 11 tiers (Initiate to Eternus) with 6 subranks each; Eternus is percentile-based. PROVEN via wiki snippets.
- Since about May 2026 Valve hides teammate/party history in-game, and some trackers show "data removed by Valve" on older matches. PROVEN (forums/press).

## Running our own GC bots

Possible (deadlock-api's code is open, including the `steam-vent` fork). But it means maintaining Steam bot accounts and risks Valve action. INFERRED: **not worth doing for an MVP.**
