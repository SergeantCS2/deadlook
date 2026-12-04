import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { Db } from "./repo";
import { schema } from "./schema";

let db: Db | null | undefined;

/** Postgres is optional: without DATABASE_URL (e.g. local dev) storage is skipped and the app still works. */
export function getDb(): Db | null {
  if (db === undefined) {
    const url = process.env.DATABASE_URL;
    db = url ? (drizzle(postgres(url, { max: 5 }), { schema }) as unknown as Db) : null;
  }
  return db;
}
