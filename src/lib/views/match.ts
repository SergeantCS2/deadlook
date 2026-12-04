import type { MatchMetadataRaw } from "../deadlock-api/types";

/** Compact match view (raw metadata is ~1.3 MB; this keeps only what the match page renders). */
export interface MatchView {
  matchId: number;
  startTime: number;
  durationS: number;
  winningTeam: number;
  averageBadge: [number | null, number | null];
  teams: [MatchPlayerView[], MatchPlayerView[]];
}

export interface MatchPlayerView {
  accountId: number;
  heroId: number;
  kills: number;
  deaths: number;
  assists: number;
  netWorth: number;
  lastHits: number;
  denies: number;
  level: number;
  /** Hero damage dealt (end-of-match total), null when the metadata lacks stat snapshots. */
  heroDamage: number | null;
  /** Items held at match end (bought and never sold), in purchase order. */
  finalItemIds: number[];
}

export function toMatchView(raw: MatchMetadataRaw): MatchView {
  const m = raw.match_info;
  const teams: [MatchPlayerView[], MatchPlayerView[]] = [[], []];
  for (const p of [...m.players].sort((a, b) => a.player_slot - b.player_slot)) {
    const team = p.team === 1 ? 1 : 0;
    teams[team].push({
      accountId: p.account_id,
      heroId: p.hero_id,
      kills: p.kills,
      deaths: p.deaths,
      assists: p.assists,
      netWorth: p.net_worth,
      lastHits: p.last_hits,
      denies: p.denies,
      level: p.level,
      heroDamage: p.stats?.at(-1)?.player_damage ?? null,
      finalItemIds: [...new Set(p.items.filter((i) => i.sold_time_s === 0).map((i) => i.item_id))],
    });
  }
  return {
    matchId: m.match_id,
    startTime: m.start_time,
    durationS: m.duration_s,
    winningTeam: m.winning_team,
    averageBadge: [m.average_badge_team0, m.average_badge_team1],
    teams,
  };
}
