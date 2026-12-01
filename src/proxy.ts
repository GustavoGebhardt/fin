/**
 * Runs before every page request:
 *
 * 1. Content Security Policy with a per-request nonce. Next.js reads the nonce
 *    from the request's CSP header and stamps it on its own scripts, so no
 *    inline script without the nonce can run (`'strict-dynamic'`).
 *    HSTS and `upgrade-insecure-requests` follow `X-Forwarded-Proto`.
 * 2. Optimistic auth: requests without a session cookie go to /login. This is
 *    only a redirect convenience — the real check is `verifySession()` in the
 *    DAL, next to the data. No database access here.
 *
 * `/login` does not bounce signed-in users based on the cookie alone: a stale
 * cookie would loop between the two redirects. The login page checks the real
 * session itself.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

const PUBLIC_ROUTES = ["/login", "/convite", "/.well-known"];

function contentSecurityPolicy(nonce: string, https: boolean): string {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // Inline style attributes come from Radix positioning and the chart theme.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https://img.logo.dev",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export default function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isPublic = PUBLIC_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));

  if (!isPublic && !getSessionCookie(req)) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  // TLS ends at nginx, which reports the original scheme. Direct calls inside
  // the Docker network (e.g. an agent on http://financas:3000) arrive without
  // it and get neither HSTS nor an HTTPS upgrade.
  const https =
    req.headers.get("x-forwarded-proto") === "https" || req.nextUrl.protocol === "https:";
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce, https);

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  if (https) {
    res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  return res;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon|apple-icon).*)"],
};
