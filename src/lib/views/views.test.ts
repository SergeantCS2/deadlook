import { describe, expect, it } from "vitest";
import type { IngestStatus, MatchMetadataRaw, PlayerMatchHistoryEntry } from "../deadlock-api/types";
import { computeCoverage } from "./coverage";
import { toMatchView } from "./match";

const player = (slot: number, team: number, items: [number, number][] = []) => ({
  account_id: 100 + slot,
  player_slot: slot,
  team,
  hero_id: slot,
  kills: 1,
  deaths: 2,
  assists: 3,
  net_worth: 1000,
  last_hits: 10,
  denies: 1,
  level: 20,
  stats: [{ player_damage: 100 }, { player_damage: 5400 }],
  items: items.map(([item_id, sold_time_s], i) => ({ game_time_s: i, item_id, sold_time_s })),
});

describe("toMatchView", () => {
  it("splits teams in slot order and keeps only unsold items, deduped", () => {
    const raw: MatchMetadataRaw = {
      match_info: {
        match_id: 1,
        start_time: 10,
        duration_s: 1800,
        winning_team: 1,
        game_mode: 1,
        match_mode: 1,
        average_badge_team0: 70,
        average_badge_team1: null,
        players: [player(3, 1), player(2, 0, [[5, 0], [6, 900], [5, 0], [7, 0]]), player(1, 0)],
      },
    };
    const v = toMatchView(raw);
    expect(v.teams[0].map((p) => p.accountId)).toEqual([101, 102]);
    expect(v.teams[1].map((p) => p.accountId)).toEqual([103]);
    expect(v.teams[0][1].finalItemIds).toEqual([5, 7]);
    expect(v.averageBadge).toEqual([70, null]);
    expect(v.teams[0][0].heroDamage).toBe(5400);
  });
});

describe("computeCoverage", () => {
  const now = 2_000_000_000;
  const h = (start_time: number) => ({ start_time }) as PlayerMatchHistoryEntry;
  const ingest = (active: boolean) => ({ active, friend_active: false, prioritized: false }) as IngestStatus;

  it("reports unknown when history failed to load", () => {
    expect(computeCoverage(null, null, now).level).toBe("unknown");
  });
  it("reports none without matches", () => {
    expect(computeCoverage([], null, now).level).toBe("none");
  });
  it("reports good when ingest is live", () => {
    expect(computeCoverage([h(now - 100)], ingest(true), now)).toMatchObject({ level: "good", liveIngest: true });
  });
  it("reports stale when the newest match is over 30 days old and nothing is ingesting", () => {
    expect(computeCoverage([h(now - 40 * 86_400)], ingest(false), now).level).toBe("stale");
  });
  it("reports partial otherwise", () => {
    expect(computeCoverage([h(now - 86_400), h(now - 5)], null, now)).toMatchObject({ level: "partial", lastMatchAt: now - 5 });
  });
});
