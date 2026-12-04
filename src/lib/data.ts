import "server-only";
import { cacheLife } from "next/cache";
import { config } from "./config";
import { createDeadlockApi } from "./deadlock-api/client";
import type { AccountId } from "./steam-id";
import { resolveVanity as resolveVanityRaw } from "./steam-id/resolve";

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

export async function getSteamProfile(accountId: AccountId) {
  "use cache";
  cacheLife("hours");
  const [profile] = await api.steamProfiles([accountId]);
  return profile ?? null;
}

export async function getRank(accountId: AccountId) {
  "use cache";
  cacheLife("minutes");
  return api.rank(accountId);
}

export async function getMatchHistory(accountId: AccountId) {
  "use cache";
  cacheLife("minutes");
  return api.matchHistory(accountId);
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
