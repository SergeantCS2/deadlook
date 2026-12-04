import { NextResponse, type NextRequest } from "next/server";
import { config as appConfig } from "@/lib/config";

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
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const canonical = appConfig.canonicalOrigin ?? request.nextUrl.origin;
  const isCanonicalHost = !appConfig.canonicalOrigin || new URL(canonical).host === host;

  if (PASTE_PATH_RE.test(pathname)) {
    const target = new URL("/go", canonical);
    target.searchParams.set("q", pathname + search);
    return NextResponse.redirect(target, isCanonicalHost ? 307 : 301);
  }

  if (!isCanonicalHost) {
    return NextResponse.redirect(new URL("/", canonical), 301);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
