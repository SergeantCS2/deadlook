import type {
  HeroAsset,
  PlayerMatchHistoryEntry,
  PlayerRank,
  RankAsset,
  SteamProfile,
} from "./types";

/** Thrown for deadlock-api errors. `isProtected` = account opted out (HTTP 403): never display (and purge once storage exists). */
export class DeadlockApiError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
  ) {
    super(`deadlock-api ${status} for ${path}`);
  }
  get isProtected() {
    return this.status === 403;
  }
}

export interface DeadlockApiOptions {
  baseUrl: string;
  apiKey?: string | null;
  fetchImpl?: typeof fetch;
}

/** Thin typed client. No framework or caching concerns here: see src/lib/data.ts. */
export function createDeadlockApi({ baseUrl, apiKey, fetchImpl = fetch }: DeadlockApiOptions) {
  async function get<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
    const url = new URL(baseUrl + path);
    for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
    const res = await fetchImpl(url, { headers: apiKey ? { "X-API-KEY": apiKey } : {} });
    if (!res.ok) throw new DeadlockApiError(res.status, path);
    return (await res.json()) as T;
  }

  return {
    steamProfiles: (accountIds: number[]) =>
      get<SteamProfile[]>("/v1/players/steam", { account_ids: accountIds.join(",") }),
    steamSearch: (query: string, limit = 10) =>
      get<SteamProfile[]>("/v1/players/steam-search", { search_query: query, limit }),
    rank: (accountId: number) => get<PlayerRank>(`/v1/players/${accountId}/rank`),
    /** Batch ranks (opted-out accounts are omitted from the result). */
    ranks: (accountIds: number[]) =>
      get<Required<PlayerRank>[]>("/v1/players/rank", { account_ids: accountIds.join(",") }),
    matchHistory: (accountId: number) =>
      get<PlayerMatchHistoryEntry[]>(`/v1/players/${accountId}/match-history`),
    heroes: () => get<HeroAsset[]>("/v1/assets/heroes"),
    rankAssets: () => get<RankAsset[]>("/v1/assets/ranks"),
  };
}

export type DeadlockApi = ReturnType<typeof createDeadlockApi>;
