import { NextResponse, type NextRequest } from "next/server";
import { config as appConfig } from "@/lib/config";
import { isValidAccountId } from "@/lib/steam-id";

/**
 * URL trick handling (docs/PLAN.md §3).
 *  1. Paste-paths on any host: /steamcommunity.com/..., /s.team/p/..., /id/x, /profiles/x, /user/x
 *  2. Lookalike / redirect-only hosts: any host that isn't the canonical origin gets a 301 to it.
 * Never renders HTML on non-canonical hosts.
 */
const PASTE_PATH_RE = /^\/(?:(?:www\.)?steamcommunity\.com\/|s\.team\/p\/|id\/|profiles\/|user\/)/i;

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // The reverse proxy (Caddy) preserves Host; nextUrl.host reflects the server's own bind address.
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0].trim().toLowerCase();
  const canonical = appConfig.canonicalOrigin ?? request.nextUrl.origin;
  // Without CANONICAL_ORIGIN (dev) every host is canonical. Set it in production, or lookalike hosts serve the app.
  const isCanonicalHost = !appConfig.canonicalOrigin || new URL(canonical).host === host;

  if (PASTE_PATH_RE.test(pathname)) {
    const target = new URL("/go", canonical);
    target.searchParams.set("q", pathname + search);
    return NextResponse.redirect(target, isCanonicalHost ? 307 : 301);
  }

  // Reject invalid ids with a real 404 (notFound() inside a streamed page would return 200).
  const player = /^\/player\/([^/]+)\/?$/.exec(pathname);
  if (isCanonicalHost && player && !(/^\d{1,10}$/.test(player[1]) && isValidAccountId(Number(player[1])))) {
    return new NextResponse("Player not found", { status: 404 });
  }
  const match = /^\/match\/([^/]+)\/?$/.exec(pathname);
  if (isCanonicalHost && match && !/^[1-9]\d{0,14}$/.test(match[1])) {
    return new NextResponse("Match not found", { status: 404 });
  }

  if (!isCanonicalHost) {
    return NextResponse.redirect(new URL("/", canonical), 301);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
