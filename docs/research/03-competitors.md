# Competitor teardown

Researched 2026-12-04. Several sites (tracklock, tracker.gg, deadlocklabs, mobalytics) and all of Reddit blocked automated fetches, so their rows below rely on search snippets and press coverage. Labels: **PROVEN**, **INFERRED**, **UNKNOWN**.

## TLDR

- **Statlocker** is the feature leader: about 60 routes, a native desktop companion, now part of the Dotabuff family, with ad rails.
- **deadlock-api.com** is the open data layer underneath most of these sites.
- **Tracker.gg** and **Mobalytics** both depend on their desktop apps.
- **Tracklock** pivoted to pro builds and its team joined U.GG.
- **Nobody is themed like Deadlock.** Every site uses a generic dark esports look. PROVEN from the CSS of statlocker, deadlock-api and deadlocktracker.

## Per site

| Site | Notable | Tech | Look |
|---|---|---|---|
| statlocker.gg | Profile tabs: Matches, Performance, Heroes, Laning, Players, Awards. Win-chance graph, 3D map, rank simulator, leaderboard history, builds you can paste in-game, item meta model, desktop companion, public API | CRA/webpack React, Cloudflare, Playwire ads | #0a0a0a + mint #69e799, Saira Condensed / Rajdhani / Barlow |
| deadlock-api.com | Analytics, player scoreboard, open data dumps, no ads | TanStack Start + Vite + Tailwind | Dark ink + red, Barlow Condensed / Inter |
| tracker.gg/deadlock | Launched 2026-05-08. Overview, match history, hero stats, leaderboards, desktop overlay | ? | ? |
| tracklock.gg | Pro builds from Eternus-rank matches; "NekoScore" MMR estimate | ? | ? |
| deadlocktracker.gg | Lookup by account ID in the URL (`/player/{id}`), its own Elo, teammates, LFG, stream widget. Match list only for top-200 live matches | Server-rendered PHP-ish + Highcharts | Navy + cream, Nunito |
| deadlocklabs.gg | Stats hub, wiki, coaching, 9 minigames | ? | ? |
| mobalytics | Profile only fills in when the desktop app is running | ? | ? |
| Deadlock Assistant (Discord bot) | /stats /history /match, built on Statlocker | | |

## Gaps we could exploit (INFERRED)

1. **Search that accepts any input.** Most sites are vague about what you can paste in.
2. **Being honest about missing data.** "We have X of your matches; here's how to add more."
3. **A rank estimate that shows its working.** Explain the method and show error bars.
4. **Deadlock's art-deco, occult-noir look.** Nobody uses it.
5. **A focused, fast site with few ads.** The alternative to Statlocker's sprawl.
6. **A web-first experience.** Most rivals need a desktop app.
7. **A better Discord bot.** The ones that exist are thin.
8. **Teammate and opponent lookup.** Valve hid it in-game. This needs care: respect opt-outs.

## What users value (INFERRED)

1. A rank/MMR estimate.
2. Full match history.
3. Teammate lookup and smurf spotting.
4. Hero tier lists by rank and patch.
5. Builds you can import in-game.
6. Automatic, complete tracking.
7. Accuracy, and honesty about gaps.
8. Leaderboards.
9. Hero and laning breakdowns.
10. A free, fast site with few ads.
