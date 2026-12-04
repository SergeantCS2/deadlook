import type { IngestStatus, PlayerMatchHistoryEntry } from "../deadlock-api/types";

/** How complete our picture of a player is, so the UI can be honest about gaps (PLAN: "coverage meter"). */
export interface Coverage {
  matchesOnRecord: number;
  lastMatchAt: number | null;
  /** True when the player's data is being actively fed (their or a friend's ingest upload, or Patreon priority). */
  liveIngest: boolean;
  /** unknown = history could not be loaded (never claim "no matches" on an error). */
  level: "good" | "partial" | "stale" | "none" | "unknown";
}

const STALE_AFTER_S = 30 * 86_400;

export function computeCoverage(history: PlayerMatchHistoryEntry[] | null, ingest: IngestStatus | null, nowS = Date.now() / 1000): Coverage {
  const matchesOnRecord = history?.length ?? 0;
  const lastMatchAt = matchesOnRecord ? Math.max(...history!.map((m) => m.start_time)) : null;
  const liveIngest = Boolean(ingest && (ingest.active || ingest.friend_active || ingest.prioritized));
  const level =
    history === null
      ? "unknown"
      : matchesOnRecord === 0 ? "none" : liveIngest ? "good" : lastMatchAt! < nowS - STALE_AFTER_S ? "stale" : "partial";
  return { matchesOnRecord, lastMatchAt, liveIngest, level };
}
