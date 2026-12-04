import { NextResponse, type NextRequest } from "next/server";
import { resolveVanity } from "@/lib/data";
import { parseSteamInput } from "@/lib/steam-id";

/**
 * Universal entry point: GET /go?q=<anything>. Search box, paste-paths and lookalike-domain
 * redirects all land here. Resolves to a player page, or falls back to name search.
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") ?? "";
  const parsed = parseSteamInput(q);
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url), 307);
  const search = (query: string) => to(`/search?q=${encodeURIComponent(query)}`);

  switch (parsed.kind) {
    case "account":
      return to(`/player/${parsed.accountId}`);
    case "vanity": {
      // Explicit /id/<name> URL: unambiguous, go straight to the player.
      const accountId = await resolveVanity(parsed.vanity).catch(() => null);
      return accountId !== null ? to(`/player/${accountId}`) : search(parsed.vanity);
    }
    case "vanityOrSearch":
      // A bare word could be a custom URL or a display name: let the search page show both.
    case "search":
      return search(parsed.query);
    case "invalid":
      return to(`/search?q=${encodeURIComponent(q)}&error=${parsed.reason}`); // reason is a fixed code
  }
}
