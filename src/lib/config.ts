/**
 * Runtime configuration. Every key is optional: the app must work keyless.
 * Secrets are read server-side only and never exposed to the client.
 */
export const config = {
  /** Canonical origin, e.g. "https://deadlook.dev". Unset in dev: any host is treated as canonical. */
  canonicalOrigin: process.env.CANONICAL_ORIGIN?.replace(/\/$/, "") || null,
  deadlockApiBase: process.env.DEADLOCK_API_BASE?.replace(/\/$/, "") || "https://api.deadlock-api.com",
  deadlockApiKey: process.env.DEADLOCK_API_KEY || null,
  steamWebApiKey: process.env.STEAM_WEB_API_KEY || null,
} as const;
