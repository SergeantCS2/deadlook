// Subset of deadlock-api response shapes we use. Source: https://api.deadlock-api.com/openapi.json
// (verified live 2026-12-04). Extend as features land.

export interface SteamProfile {
  account_id: number;
  personaname: string;
  profileurl: string;
  avatar: string;
  avatarmedium: string;
  avatarfull: string;
  countrycode: string | null;
  last_updated: string;
  matches_played_last_30d: number | null;
  last_team_avg_badge: number | null;
}

export interface PlayerRank {
  account_id?: number;
  /** Badge: tier = leading digits, subtier = last digit. 0 = unranked/placements. */
  badge: number;
  rank: number;
  subrank: number;
  last_match: number | null;
}

/** 0 invalid, 1 win, 2 loss, 3 penalized, 4 penalized party, 5 not scored. */
export type PlayerMatchOutcome = 0 | 1 | 2 | 3 | 4 | 5;

export interface PlayerMatchHistoryEntry {
  account_id: number;
  match_id: number;
  hero_id: number;
  hero_level: number;
  start_time: number;
  game_mode: number;
  match_mode: number;
  player_team: number;
  player_kills: number;
  player_deaths: number;
  player_assists: number;
  denies: number;
  net_worth: number;
  last_hits: number;
  abandoned_time_s: number | null;
  match_duration_s: number;
  match_result: number;
  player_match_outcome: PlayerMatchOutcome;
  ranked_display_badge: number | null;
  ranked_delta: number | null;
}

export interface HeroAsset {
  id: number;
  name: string;
  class_name: string;
  player_selectable: boolean;
  images: Partial<Record<"icon_image_small" | "icon_image_small_webp" | "icon_hero_card" | "icon_hero_card_webp", string>>;
}

export interface RankAsset {
  tier: number;
  name: string;
  color: string;
  images: Partial<Record<string, string>>;
}
