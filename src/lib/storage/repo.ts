import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { PlayerMatchHistoryEntry, PlayerRank, SteamProfile } from "../deadlock-api/types";
import type { AccountId } from "../steam-id";
import { optOuts, playerMatches, players, rankSnapshots, schema } from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export const STORAGE_POLICY = {
  /** Untracked players are evicted after this many days without a profile view. */
  evictAfterDays: 90,
  /** Tracked players unviewed this long stop being polled daily (rank history is kept). */
  untrackAfterDays: 180,
  /** Profile views at which a player becomes tracked (kept + daily rank snapshots). */
  trackAtViews: 2,
  /** Repeat views within this window count once (dedupes double renders and refresh spam). */
  viewDedupeMinutes: 30,
  /** Hard cap on untracked players; beyond it the least recently viewed are evicted first. */
  maxUntrackedPlayers: Number(process.env.STORAGE_MAX_UNTRACKED_PLAYERS) || 200_000,
} as const;

export const DAY_MS = 86_400_000;

/** A view only counts if the account plausibly exists (avoids rows for typo'd / bogus ids). */
export function isWorthStoring(obs: PlayerObservation) {
  return obs.profile !== null || (obs.history?.length ?? 0) > 0;
}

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
      tracked: false,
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
        everTracked: sql`${players.everTracked} or ${players.tracked} or ${players.viewCount} + ${newVisit} >= ${STORAGE_POLICY.trackAtViews}`,
        lastViewedAt: now,
      },
    });
  await db.delete(optOuts).where(eq(optOuts.accountId, accountId)); // viewable again: no longer opted out
  await storeObservation(db, accountId, obs, now);
}

/** Persist rank (only on change) and match summaries. Used by profile views and the snapshot job. */
export async function storeObservation(db: Db, accountId: AccountId, obs: PlayerObservation, now = new Date()) {
  // Per-player advisory lock: concurrent writers (double renders, page view + worker) must not
  // both pass the "rank changed?" check and insert duplicate snapshots.
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${accountId})`);
    if (obs.rank) {
      const [last] = await tx
        .select({ badge: rankSnapshots.badge })
        .from(rankSnapshots)
        .where(eq(rankSnapshots.accountId, accountId))
        .orderBy(desc(rankSnapshots.capturedAt))
        .limit(1);
      if (!last || last.badge !== obs.rank.badge) {
        await tx
          .insert(rankSnapshots)
          .values({ accountId, capturedAt: now, badge: obs.rank.badge, rank: obs.rank.rank, subrank: obs.rank.subrank })
          .onConflictDoNothing();
      }
    }

    if (obs.history?.length) {
      await tx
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
  });
}

/** Opt-out (deadlock-api 403): remove everything we hold (cascades) and remember the opt-out. */
export async function purgePlayer(db: Db, accountId: AccountId) {
  await db.delete(players).where(eq(players.accountId, accountId));
  await db.insert(optOuts).values({ accountId }).onConflictDoUpdate({ target: optOuts.accountId, set: { seenAt: new Date() } });
}

/** Of the given accounts, which have we seen opt out? */
export async function findOptedOut(db: Db, accountIds: AccountId[]): Promise<Set<number>> {
  if (accountIds.length === 0) return new Set();
  const rows = await db.select({ id: optOuts.accountId }).from(optOuts).where(inArray(optOuts.accountId, accountIds));
  return new Set(rows.map((r) => r.id));
}

/** Stop daily polling of tracked players nobody has viewed for `untrackAfterDays`. Returns count. */
export async function untrackStalePlayers(db: Db, now = new Date()) {
  const cutoff = new Date(now.getTime() - STORAGE_POLICY.untrackAfterDays * DAY_MS);
  const rows = await db
    .update(players)
    .set({ tracked: false })
    .where(and(eq(players.tracked, true), lt(players.lastViewedAt, cutoff)))
    .returning({ accountId: players.accountId });
  return rows.length;
}

/**
 * Eviction for untracked players unviewed within `evictAfterDays`, plus the hard cap.
 *  - never tracked: the player and all their data are deleted
 *  - formerly tracked: match summaries are deleted; the slim player row and rank history are kept
 */
export async function evictStalePlayers(db: Db, now = new Date(), maxUntracked = STORAGE_POLICY.maxUntrackedPlayers) {
  const cutoff = new Date(now.getTime() - STORAGE_POLICY.evictAfterDays * DAY_MS);
  const stale = and(eq(players.tracked, false), lt(players.lastViewedAt, cutoff));

  const deleted = await db
    .delete(players)
    .where(and(stale, eq(players.everTracked, false)))
    .returning({ accountId: players.accountId });

  const formerIds = (
    await db.select({ accountId: players.accountId }).from(players).where(and(stale, eq(players.everTracked, true)))
  ).map((r) => r.accountId);
  if (formerIds.length) await db.delete(playerMatches).where(inArray(playerMatches.accountId, formerIds));

  // Hard cap: keep only the most recently viewed never-tracked players.
  const overCapIds = (
    await db
      .select({ accountId: players.accountId })
      .from(players)
      .where(and(eq(players.tracked, false), eq(players.everTracked, false)))
      .orderBy(desc(players.lastViewedAt))
      .offset(maxUntracked)
  ).map((r) => r.accountId);
  if (overCapIds.length) await db.delete(players).where(inArray(players.accountId, overCapIds));

  return { deleted: deleted.length + overCapIds.length, matchesTrimmedFor: formerIds.length };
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
