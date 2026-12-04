import { accountIdFromSteamId64, type AccountId } from "./index";

export interface VanityResolverOptions {
  steamWebApiKey?: string | null;
  fetchImpl?: typeof fetch;
}

/**
 * Resolve a Steam custom URL name to an account id.
 * Uses the Steam Web API when a key is configured, else the key-free community XML endpoint.
 * Returns null when the name does not exist. Throws on transport/rate-limit errors so callers
 * never cache a failure as "not found".
 */
export async function resolveVanity(
  vanity: string,
  { steamWebApiKey, fetchImpl = fetch }: VanityResolverOptions = {},
): Promise<AccountId | null> {
  if (steamWebApiKey) {
    const url = new URL("https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1/");
    url.searchParams.set("key", steamWebApiKey);
    url.searchParams.set("vanityurl", vanity);
    const res = await fetchImpl(url);
    if (res.ok) {
      const body = (await res.json()) as { response?: { success?: number; steamid?: string } };
      if (body.response?.success === 1 && body.response.steamid) {
        return accountIdFromSteamId64(body.response.steamid);
      }
      if (body.response?.success === 42) return null; // EResult NoMatch
    }
    // Key revoked / rate limited: fall through to the XML endpoint.
  }

  const res = await fetchImpl(`https://steamcommunity.com/id/${encodeURIComponent(vanity)}/?xml=1`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`steamcommunity vanity lookup failed: ${res.status}`);
  const match = /<steamID64>\s*(\d{17})\s*<\/steamID64>/.exec(await res.text());
  return match ? accountIdFromSteamId64(match[1]) : null;
}
