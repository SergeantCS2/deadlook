import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeEach, describe, expect, it } from "vitest";
import type { PlayerMatchHistoryEntry, PlayerRank } from "../deadlock-api/types";
import {
  type Db,
  evictStalePlayers,
  findOptedOut,
  untrackStalePlayers,
  isWorthStoring,
  getRankHistory,
  listTrackedPlayers,
  purgePlayer,
  recordProfileView,
  storeObservation,
} from "./repo";
import { playerMatches, players, schema } from "./schema";

const A = 22202;
const DAY = 86_400_000;
const rank = (badge: number): PlayerRank => ({ badge, rank: Math.floor(badge / 10), subrank: badge % 10, last_match: null });
const match = (match_id: number): PlayerMatchHistoryEntry => ({
  account_id: A,
  match_id,
  hero_id: 1,
  hero_level: 30,
  start_time: 1_790_000_000 + match_id,
  game_mode: 1,
  match_mode: 1,
  player_team: 0,
  player_kills: 5,
  player_deaths: 3,
  player_assists: 7,
  denies: 0,
  net_worth: 30000,
  last_hits: 120,
  abandoned_time_s: 0,
  match_duration_s: 1800,
  match_result: 0,
  player_match_outcome: 1,
  ranked_display_badge: 72,
  ranked_delta: 1,
});

let db: Db;

beforeEach(async () => {
  const d = drizzle(new PGlite(), { schema });
  await migrate(d, { migrationsFolder: "./drizzle" });
  db = d as unknown as Db;
});

const empty = { profile: null, rank: null, history: null };

describe("recordProfileView", () => {
  it("creates the player untracked on first view, tracked from the 2nd visit", async () => {
    const t = Date.now();
    await recordProfileView(db, A, empty, new Date(t));
    expect((await db.select().from(players))[0]).toMatchObject({ viewCount: 1, tracked: false });
    await recordProfileView(db, A, empty, new Date(t + 31 * 60_000));
    expect((await db.select().from(players))[0]).toMatchObject({ viewCount: 2, tracked: true });
    expect(await listTrackedPlayers(db)).toEqual([{ accountId: A }]);
  });

  it("counts repeat views within 30 minutes once", async () => {
    const t = Date.now();
    await recordProfileView(db, A, empty, new Date(t));
    await recordProfileView(db, A, empty, new Date(t + 1000));
    await recordProfileView(db, A, empty, new Date(t + 29 * 60_000));
    expect((await db.select().from(players))[0]).toMatchObject({ viewCount: 1, tracked: false });
  });

  it("keeps the last known name when a later fetch has no profile", async () => {
    const profile = { personaname: "Rabscuttle", avatarmedium: "a.jpg" } as never;
    await recordProfileView(db, A, { ...empty, profile });
    await recordProfileView(db, A, empty);
    expect((await db.select().from(players))[0].personaname).toBe("Rabscuttle");
  });
});

describe("storeObservation", () => {
  beforeEach(() => recordProfileView(db, A, empty));

  it("writes a rank snapshot only when the badge changes", async () => {
    const t = Date.now();
    await storeObservation(db, A, { ...empty, rank: rank(72) }, new Date(t));
    await storeObservation(db, A, { ...empty, rank: rank(72) }, new Date(t + 1000));
    await storeObservation(db, A, { ...empty, rank: rank(73) }, new Date(t + 2000));
    expect((await getRankHistory(db, A)).map((r) => r.badge)).toEqual([72, 73]);
  });

  it("does not duplicate snapshots under concurrent writers", async () => {
    await Promise.all([1, 2, 3].map(() => storeObservation(db, A, { ...empty, rank: rank(0) })));
    expect(await getRankHistory(db, A)).toHaveLength(1);
  });

  it("dedupes match summaries", async () => {
    await storeObservation(db, A, { ...empty, history: [match(1), match(2)] });
    await storeObservation(db, A, { ...empty, history: [match(2), match(3)] });
    expect(await db.select().from(playerMatches)).toHaveLength(3);
  });
});

describe("evictStalePlayers", () => {
  it("evicts untracked players unviewed for 90+ days, with their data, keeping tracked ones", async () => {
    const now = new Date();
    const old = new Date(now.getTime() - 91 * DAY);
    await recordProfileView(db, 1, { ...empty, history: [match(1)] }, old);
    await recordProfileView(db, 2, empty, new Date(old.getTime() - 60 * 60_000));
    await recordProfileView(db, 2, empty, old); // 2nd visit an hour later: tracked
    await recordProfileView(db, 3, empty, new Date(now.getTime() - 10 * DAY));

    expect(await evictStalePlayers(db, now)).toEqual({ deleted: 1, matchesTrimmedFor: 0 });
    expect((await db.select({ id: players.accountId }).from(players)).map((r) => r.id).sort()).toEqual([2, 3]);
    expect(await db.select().from(playerMatches)).toHaveLength(0);
  });
});

describe("untracking", () => {
  it("untracks after 180 days unviewed, then trims matches but keeps rank history", async () => {
    const now = Date.now();
    const old = now - 200 * DAY;
    await recordProfileView(db, A, { profile: null, rank: rank(72), history: [match(1)] }, new Date(old - 3_600_000));
    await recordProfileView(db, A, empty, new Date(old)); // tracked
    expect(await untrackStalePlayers(db, new Date(now))).toBe(1);
    expect(await evictStalePlayers(db, new Date(now))).toEqual({ deleted: 0, matchesTrimmedFor: 1 });
    expect((await db.select().from(players))[0]).toMatchObject({ tracked: false, everTracked: true });
    expect(await db.select().from(playerMatches)).toHaveLength(0);
    expect((await getRankHistory(db, A)).map((r) => r.badge)).toEqual([72]);
  });

  it("re-tracks a formerly tracked player on their next visit", async () => {
    const now = Date.now();
    const old = now - 200 * DAY;
    await recordProfileView(db, A, empty, new Date(old - 3_600_000));
    await recordProfileView(db, A, empty, new Date(old));
    await untrackStalePlayers(db, new Date(now));
    await recordProfileView(db, A, empty, new Date(now));
    expect((await db.select().from(players))[0].tracked).toBe(true);
  });
});

describe("hard cap", () => {
  it("evicts the least recently viewed untracked players beyond the cap", async () => {
    const t = Date.now();
    for (const id of [1, 2, 3]) await recordProfileView(db, id, empty, new Date(t - id * 60_000));
    expect((await evictStalePlayers(db, new Date(t), 2)).deleted).toBe(1);
    expect((await db.select({ id: players.accountId }).from(players)).map((r) => r.id).sort()).toEqual([1, 2]);
  });
});

describe("isWorthStoring", () => {
  it("only stores accounts that plausibly exist", () => {
    expect(isWorthStoring(empty)).toBe(false);
    expect(isWorthStoring({ ...empty, history: [] })).toBe(false);
    expect(isWorthStoring({ ...empty, history: [match(1)] })).toBe(true);
    expect(isWorthStoring({ ...empty, profile: {} as never })).toBe(true);
  });
});

describe("purgePlayer", () => {
  it("remembers the opt-out until the player is viewable again", async () => {
    await purgePlayer(db, A);
    expect(await findOptedOut(db, [A, 1])).toEqual(new Set([A]));
    await recordProfileView(db, A, empty);
    expect(await findOptedOut(db, [A])).toEqual(new Set());
  });

  it("removes the player and all their stored data", async () => {
    await recordProfileView(db, A, { profile: null, rank: rank(72), history: [match(1)] });
    await purgePlayer(db, A);
    expect(await db.select().from(players)).toHaveLength(0);
    expect(await db.select().from(playerMatches)).toHaveLength(0);
    expect(await getRankHistory(db, A)).toHaveLength(0);
  });
});
