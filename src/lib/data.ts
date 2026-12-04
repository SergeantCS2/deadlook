import "server-only";
import { cacheLife } from "next/cache";
import { config } from "./config";
import { createDeadlockApi } from "./deadlock-api/client";
import { guardOptOut } from "./deadlock-api/guard";
import type { SteamProfile } from "./deadlock-api/types";
import type { AccountId } from "./steam-id";
import { resolveVanity as resolveVanityRaw } from "./steam-id/resolve";
import { toMatchView } from "./views/match";

// Server-side cached reads. TTLs follow docs/PLAN.md (assets long, player data short).
// Postgres persistence (storage policy, PLAN §6) is a later layer on top of these.

const api = createDeadlockApi({ baseUrl: config.deadlockApiBase, apiKey: config.deadlockApiKey });

export async function getHeroes() {
  "use cache";
  cacheLife("days");
  const heroes = await api.heroes();
  return new Map(heroes.map((h) => [h.id, h]));
}

export async function getRankAssets() {
  "use cache";
  cacheLife("days");
  return api.rankAssets();
}

// Player-scoped reads return Guarded<T>: { optedOut: true } for a deadlock-api 403 (see guard.ts).

export async function getSteamProfile(accountId: AccountId) {
  "use cache";
  cacheLife("hours");
  return guardOptOut(api.steamProfiles([accountId]).then(([p]) => p ?? null));
}

export async function getRank(accountId: AccountId) {
  "use cache";
  cacheLife("minutes");
  return guardOptOut(api.rank(accountId));
}

export async function getMatchHistory(accountId: AccountId) {
  "use cache";
  cacheLife("minutes");
  return guardOptOut(api.matchHistory(accountId));
}

export async function searchPlayers(query: string) {
  "use cache";
  cacheLife("minutes");
  return api.steamSearch(query, 10);
}

/** Vanity names are case-insensitive: normalise before the cache key is formed. */
export function resolveVanity(vanity: string) {
  return resolveVanityCached(vanity.toLowerCase());
}

async function resolveVanityCached(vanity: string) {
  "use cache";
  cacheLife("days");
  // Throws on transport errors, so only real answers (id or "doesn't exist") are cached.
  return resolveVanityRaw(vanity, { steamWebApiKey: config.steamWebApiKey });
}

export async function getSteamProfiles(accountIds: AccountId[]) {
  "use cache";
  cacheLife("hours");
  if (accountIds.length === 0) return new Map<number, SteamProfile>();
  // Opted-out accounts are omitted by deadlock-api, so they never appear in our UI.
  const profiles = await api.steamProfiles(accountIds.slice(0, 100));
  return new Map(profiles.map((p) => [p.account_id, p]));
}

export async function getHeroStats(accountId: AccountId) {
  "use cache";
  cacheLife("hours"); // expensive analytics queries upstream
  return guardOptOut(api.heroStats(accountId));
}

export async function getMateStats(accountId: AccountId) {
  "use cache";
  cacheLife("hours"); // expensive analytics queries upstream
  return guardOptOut(api.mateStats(accountId));
}

export async function getEnemyStats(accountId: AccountId) {
  "use cache";
  cacheLife("hours"); // expensive analytics queries upstream
  return guardOptOut(api.enemyStats(accountId));
}

export async function getRegion(accountId: AccountId) {
  "use cache";
  cacheLife("days");
  return guardOptOut(api.region(accountId));
}

export async function getIngestStatus(accountId: AccountId) {
  "use cache";
  cacheLife("minutes");
  return guardOptOut(api.ingestStatus(accountId));
}

/** Match page data, trimmed to a compact view before caching (raw metadata is ~1.3 MB). */
export async function getMatch(matchId: number) {
  "use cache";
  cacheLife("days"); // finished matches don't change
  return toMatchView(await api.matchMetadata(matchId));
}

/** Purchasable items only, trimmed to names (all the UI shows so far). */
export async function getItems() {
  "use cache";
  cacheLife("days");
  const items = await api.items();
  return new Map(
    items
      .filter((i) => i.type === "upgrade")
      .map((i) => [i.id, { name: i.name }]),
  );
}
