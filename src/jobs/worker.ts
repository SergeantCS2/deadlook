/**
 * Background worker (docs/PLAN.md §6): applies migrations, then daily at WORKER_RUN_HOUR_UTC (default 04:00)
 *  - untracks players unviewed for 180 days (rank history kept), evicts untracked players unviewed
 *    for 90 days, and enforces the untracked-row cap
 *  - snapshots rank + match summaries for tracked players (purging any that opted out)
 * Run: `npm run worker` (needs DATABASE_URL). `--once` runs a single pass and exits.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { config } from "../lib/config";
import { createDeadlockApi, DeadlockApiError } from "../lib/deadlock-api/client";
import type { PlayerRank } from "../lib/deadlock-api/types";
import {
  DAY_MS,
  type Db,
  evictStalePlayers,
  listTrackedPlayers,
  purgePlayer,
  storeObservation,
  untrackStalePlayers,
} from "../lib/storage/repo";
import { schema } from "../lib/storage/schema";

const RANK_BATCH = 100;
const REQUEST_DELAY_MS = 250; // ~4 req/s, polite pacing for a free community API
const MAX_RETRIES = 3;
const RUN_HOUR_UTC = Number(process.env.WORKER_RUN_HOUR_UTC ?? 4);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (...a: unknown[]) => console.log(new Date().toISOString(), "[worker]", ...a);

/** Retry rate limits (429) and server errors (5xx) with exponential backoff. Other errors propagate. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const retryable = e instanceof DeadlockApiError && (e.status === 429 || e.status >= 500);
      if (!retryable || attempt >= MAX_RETRIES) throw e;
      await sleep(2 ** attempt * 5_000);
    }
  }
}

export function msUntilNextRun(now: Date, hourUtc = RUN_HOUR_UTC) {
  const next = new Date(now);
  next.setUTCHours(hourUtc, 0, 0, 0);
  if (next <= now) next.setTime(next.getTime() + DAY_MS);
  return next.getTime() - now.getTime();
}

async function dailyPass(db: Db) {
  const api = createDeadlockApi({ baseUrl: config.deadlockApiBase, apiKey: config.deadlockApiKey });
  log("untracked", await untrackStalePlayers(db), "players unviewed for 180 days");
  const evicted = await evictStalePlayers(db);
  log(`evicted ${evicted.deleted} players; trimmed matches for ${evicted.matchesTrimmedFor} formerly tracked`);

  const tracked = (await listTrackedPlayers(db)).map((p) => p.accountId);
  let ok = 0;
  let purged = 0;
  let failed = 0;
  for (let i = 0; i < tracked.length; i += RANK_BATCH) {
    const batch = tracked.slice(i, i + RANK_BATCH);
    let ranks = new Map<number, PlayerRank>();
    try {
      ranks = new Map((await withRetry(() => api.ranks(batch))).map((r) => [r.account_id, r]));
    } catch (e) {
      log("rank batch failed; continuing without ranks", String(e)); // match summaries still stored
    }
    for (const accountId of batch) {
      try {
        const history = await withRetry(() => api.matchHistory(accountId));
        await storeObservation(db, accountId, { profile: null, rank: ranks.get(accountId) ?? null, history });
        ok++;
      } catch (e) {
        if (e instanceof DeadlockApiError && e.isProtected) {
          await purgePlayer(db, accountId).catch((pe) => log("purge failed", accountId, String(pe)));
          purged++;
        } else {
          failed++;
          log("snapshot failed", accountId, String(e));
        }
      }
      await sleep(REQUEST_DELAY_MS);
    }
  }
  log(`snapshotted ${ok}/${tracked.length} tracked; purged ${purged} opt-outs; ${failed} failed`);
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required for the worker");
  const client = postgres(url, { max: 2 });
  const db = drizzle(client, { schema }) as unknown as Db;
  await migrate(db as never, { migrationsFolder: "./drizzle" });
  log("migrations applied");

  const once = process.argv.includes("--once");
  while (true) {
    if (!once) {
      const wait = msUntilNextRun(new Date());
      log(`next pass in ${Math.round(wait / 60_000)} min`);
      await sleep(wait);
    }
    try {
      await dailyPass(db);
    } catch (e) {
      log("daily pass failed", String(e));
    }
    if (once) break;
  }
  await client.end();
}

if (process.argv[1]?.endsWith("worker.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
