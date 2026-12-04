import { DeadlockApiError } from "./client";

/**
 * Result of a player-scoped read. Opt-outs (HTTP 403) are returned as a value because errors
 * thrown inside `use cache` functions lose their class across the cache boundary (Next 16 docs,
 * directives/use-cache.md "Thrown errors"). Other failures still throw, so they are never cached.
 */
export type Guarded<T> = { optedOut: false; data: T } | { optedOut: true };

export async function guardOptOut<T>(promise: Promise<T>): Promise<Guarded<T>> {
  try {
    return { optedOut: false, data: await promise };
  } catch (e) {
    if (e instanceof DeadlockApiError && e.isProtected) return { optedOut: true };
    throw e;
  }
}
