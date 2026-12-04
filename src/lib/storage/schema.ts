import { bigint, boolean, index, integer, pgTable, primaryKey, smallint, text, timestamp } from "drizzle-orm/pg-core";

// Demand-driven storage (docs/PLAN.md §6): only players someone looked up. deadlock-api stays the system of record.

export const players = pgTable(
  "players",
  {
    accountId: bigint("account_id", { mode: "number" }).primaryKey(),
    personaname: text("personaname"),
    avatar: text("avatar"),
    viewCount: integer("view_count").notNull().default(0),
    /** Tracked = kept indefinitely and rank-snapshotted daily (2+ views). */
    tracked: boolean("tracked").notNull().default(false),
    /** Once tracked, rank history is kept forever even after untracking (decision 2026-12-04). */
    everTracked: boolean("ever_tracked").notNull().default(false),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastViewedAt: timestamp("last_viewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("players_eviction_idx").on(t.tracked, t.lastViewedAt)],
);

/** Written only when the rank changes, so it stays tiny. */
export const rankSnapshots = pgTable(
  "rank_snapshots",
  {
    accountId: bigint("account_id", { mode: "number" })
      .notNull()
      .references(() => players.accountId, { onDelete: "cascade" }),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull().defaultNow(),
    badge: integer("badge").notNull(),
    rank: smallint("rank").notNull(),
    subrank: smallint("subrank").notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.capturedAt] })],
);

/** Compact per-match summary (~150 B/row). Full match metadata is never stored. */
export const playerMatches = pgTable(
  "player_matches",
  {
    accountId: bigint("account_id", { mode: "number" })
      .notNull()
      .references(() => players.accountId, { onDelete: "cascade" }),
    matchId: bigint("match_id", { mode: "number" }).notNull(),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    heroId: smallint("hero_id").notNull(),
    outcome: smallint("outcome").notNull(),
    kills: smallint("kills").notNull(),
    deaths: smallint("deaths").notNull(),
    assists: smallint("assists").notNull(),
    netWorth: integer("net_worth").notNull(),
    lastHits: smallint("last_hits").notNull(),
    durationS: integer("duration_s").notNull(),
    rankedBadge: integer("ranked_badge"),
    rankedDelta: smallint("ranked_delta"),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.matchId] }), index("player_matches_time_idx").on(t.accountId, t.startTime)],
);

/**
 * Accounts seen returning deadlock-api 403 (opted out). Kept as a local safety net so they are hidden
 * from teammate lists and scoreboards even if an upstream batch endpoint still returns them.
 * Cleared when the account is viewable again.
 */
export const optOuts = pgTable("opt_outs", {
  accountId: bigint("account_id", { mode: "number" }).primaryKey(),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
});

export const schema = { players, rankSnapshots, playerMatches, optOuts };
