/**
 * Background worker (docs/PLAN.md §6): applies migrations, then once a day
 *  - evicts untracked players unviewed for 90 days
 *  - snapshots rank + match summaries for tracked players (purging any that opted out)
 * Run: `npm run worker` (needs DATABASE_URL). `--once` runs a single pass and exits.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { config } from "../lib/config";
import { createDeadlockApi, DeadlockApiError } from "../lib/deadlock-api/client";
import { type Db, evictStalePlayers, listTrackedPlayers, purgePlayer, storeObservation } from "../lib/storage/repo";
import { schema } from "../lib/storage/schema";

const DAY_MS = 86_400_000;
const RANK_BATCH = 500;
const HISTORY_DELAY_MS = 250; // ~4 req/s, far under deadlock-api's stored-history limit

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (...a: unknown[]) => console.log(new Date().toISOString(), "[worker]", ...a);

async function dailyPass(db: Db) {
  const api = createDeadlockApi({ baseUrl: config.deadlockApiBase, apiKey: config.deadlockApiKey });
  log("evicted", await evictStalePlayers(db), "stale players");

  const tracked = (await listTrackedPlayers(db)).map((p) => p.accountId);
  let purged = 0;
  for (let i = 0; i < tracked.length; i += RANK_BATCH) {
    const batch = tracked.slice(i, i + RANK_BATCH);
    const ranks = new Map((await api.ranks(batch)).map((r) => [r.account_id, r]));
    for (const accountId of batch) {
      try {
        const history = await api.matchHistory(accountId);
        await storeObservation(db, accountId, { profile: null, rank: ranks.get(accountId) ?? null, history });
      } catch (e) {
        if (e instanceof DeadlockApiError && e.isProtected) {
          await purgePlayer(db, accountId);
          purged++;
        } else log("snapshot failed", accountId, String(e));
      }
      await sleep(HISTORY_DELAY_MS);
    }
  }
  log("snapshotted", tracked.length - purged, "tracked players; purged", purged, "opt-outs");
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required for the worker");
  const client = postgres(url, { max: 2 });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  log("migrations applied");

  do {
    try {
      await dailyPass(db as unknown as Db);
    } catch (e) {
      log("daily pass failed", String(e));
    }
    if (process.argv.includes("--once")) break;
    await sleep(DAY_MS);
  } while (true);
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
