import "server-only";
import { after } from "next/server";
import type { AccountId } from "../steam-id";
import { getDb } from "./db";
import { findOptedOut, isWorthStoring, type PlayerObservation, purgePlayer, recordProfileView } from "./repo";

// Page-facing storage hooks. Writes run after the response; failures are logged, never shown.

const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|discord|embedly|curl|wget|python|headless/i;

/** Persist a profile view, unless it's a bot/link-preview or the account doesn't plausibly exist. */
export function scheduleProfileView(accountId: AccountId, obs: PlayerObservation, userAgent: string | null) {
  const db = getDb();
  if (!db || !isWorthStoring(obs) || !userAgent || BOT_UA.test(userAgent)) return;
  after(() => recordProfileView(db, accountId, obs).catch((e) => console.error("recordProfileView failed", accountId, e)));
}

/** Opt-out (deadlock-api 403): remove everything we hold about the account and remember it. */
export function schedulePurge(accountId: AccountId) {
  const db = getDb();
  if (!db) return;
  after(() => purgePlayer(db, accountId).catch((e) => console.error("purge failed", accountId, e)));
}

/** Accounts we have seen opt out (empty without a database). Used to hide them from lists and scoreboards. */
export async function knownOptOuts(accountIds: AccountId[]): Promise<Set<number>> {
  const db = getDb();
  if (!db) return new Set();
  return findOptedOut(db, accountIds).catch(() => new Set<number>());
}
