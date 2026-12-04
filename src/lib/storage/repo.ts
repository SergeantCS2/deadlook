import { and, desc, eq, lt, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { PlayerMatchHistoryEntry, PlayerRank, SteamProfile } from "../deadlock-api/types";
import type { AccountId } from "../steam-id";
import { playerMatches, players, rankSnapshots, schema } from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export const STORAGE_POLICY = {
  /** Untracked players are evicted after this many days without a profile view. */
  evictAfterDays: 90,
  /** Profile views at which a player becomes tracked (kept + daily rank snapshots). */
  trackAtViews: 2,
  /** Repeat views within this window count once (dedupes double renders and refresh spam). */
  viewDedupeMinutes: 30,
} as const;

export interface PlayerObservation {
  profile: SteamProfile | null;
  rank: PlayerRank | null;
  history: PlayerMatchHistoryEntry[] | null;
}

/** Record that someone viewed a player's profile, persisting what we just fetched. */
export async function recordProfileView(db: Db, accountId: AccountId, obs: PlayerObservation, now = new Date()) {
  const windowStart = new Date(now.getTime() - STORAGE_POLICY.viewDedupeMinutes * 60_000);
  const newVisit = sql`(case when ${players.lastViewedAt} < ${windowStart.toISOString()}::timestamptz then 1 else 0 end)`;
  await db
    .insert(players)
    .values({
      accountId,
      personaname: obs.profile?.personaname ?? null,
      avatar: obs.profile?.avatarmedium ?? null,
      viewCount: 1,
      tracked: STORAGE_POLICY.trackAtViews <= 1,
      firstSeenAt: now,
      lastViewedAt: now,
    })
    .onConflictDoUpdate({
      target: players.accountId,
      set: {
        personaname: sql`coalesce(excluded.personaname, ${players.personaname})`,
        avatar: sql`coalesce(excluded.avatar, ${players.avatar})`,
        viewCount: sql`${players.viewCount} + ${newVisit}`,
        tracked: sql`${players.tracked} or ${players.viewCount} + ${newVisit} >= ${STORAGE_POLICY.trackAtViews}`,
        lastViewedAt: now,
      },
    });
  await storeObservation(db, accountId, obs, now);
}

/** Persist rank (only on change) and match summaries. Used by profile views and the snapshot job. */
export async function storeObservation(db: Db, accountId: AccountId, obs: PlayerObservation, now = new Date()) {
  if (obs.rank) {
    const [last] = await db
      .select({ badge: rankSnapshots.badge })
      .from(rankSnapshots)
      .where(eq(rankSnapshots.accountId, accountId))
      .orderBy(desc(rankSnapshots.capturedAt))
      .limit(1);
    if (!last || last.badge !== obs.rank.badge) {
      await db
        .insert(rankSnapshots)
        .values({ accountId, capturedAt: now, badge: obs.rank.badge, rank: obs.rank.rank, subrank: obs.rank.subrank })
        .onConflictDoNothing();
    }
  }

  if (obs.history?.length) {
    await db
      .insert(playerMatches)
      .values(
        obs.history.map((m) => ({
          accountId,
          matchId: m.match_id,
          startTime: new Date(m.start_time * 1000),
          heroId: m.hero_id,
          outcome: m.player_match_outcome,
          kills: m.player_kills,
          deaths: m.player_deaths,
          assists: m.player_assists,
          netWorth: m.net_worth,
          lastHits: m.last_hits,
          durationS: m.match_duration_s,
          rankedBadge: m.ranked_display_badge,
          rankedDelta: m.ranked_delta,
        })),
      )
      .onConflictDoNothing();
  }
}

/** Opt-out (deadlock-api 403): remove everything we hold. Cascades to snapshots and matches. */
export async function purgePlayer(db: Db, accountId: AccountId) {
  await db.delete(players).where(eq(players.accountId, accountId));
}

/** Delete untracked players not viewed within the eviction window. Returns the number evicted. */
export async function evictStalePlayers(db: Db, now = new Date()) {
  const cutoff = new Date(now.getTime() - STORAGE_POLICY.evictAfterDays * 86_400_000);
  const deleted = await db
    .delete(players)
    .where(and(eq(players.tracked, false), lt(players.lastViewedAt, cutoff)))
    .returning({ accountId: players.accountId });
  return deleted.length;
}

export async function listTrackedPlayers(db: Db) {
  return db.select({ accountId: players.accountId }).from(players).where(eq(players.tracked, true));
}

export async function getRankHistory(db: Db, accountId: AccountId) {
  return db
    .select()
    .from(rankSnapshots)
    .where(eq(rankSnapshots.accountId, accountId))
    .orderBy(rankSnapshots.capturedAt);
}
