import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Edge middleware does two things:
 *
 * 1. Coarse auth gate — redirect clearly-unauthenticated requests away from
 *    protected sections by checking for a session cookie. Defense-in-depth only;
 *    authoritative role/ownership checks happen server-side in each route via
 *    `requireUser` / `requireRole` (src/lib/guards.ts). We avoid Prisma here
 *    because middleware runs on the edge runtime.
 *
 * 2. Content-Security-Policy with a per-request nonce (production only). The
 *    nonce is set on the request headers so Next.js stamps it onto its own inline
 *    bootstrap scripts, and on the response so the browser enforces it. With
 *    `'strict-dynamic'`, only our nonced scripts (and what they load) run — an
 *    injected <script> is blocked, which is the core XSS mitigation. Styles stay
 *    on 'unsafe-inline' (React inline styles + the admin theme <style>), which is
 *    far lower risk than script injection.
 */
const PROTECTED_PREFIXES = [
  "/dashboard",
  "/profile",
  "/templates",
  "/members",
  "/tournaments",
  "/settings",
  "/stats",
  "/groups",
  "/help",
  "/import",
];

/** Allow Sentry's ingest host in connect-src when error tracking is configured. */
function sentryOrigin(): string {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return "";
  try {
    return " " + new URL(dsn).origin;
  } catch {
    return "";
  }
}

function contentSecurityPolicy(nonce: string): string {
  const directives = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    // Styles: React inline style props + the admin theme <style> + Google Fonts CSS.
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
    `font-src 'self' https://fonts.gstatic.com data:`,
    `img-src 'self' data: blob:`,
    `connect-src 'self'${sentryOrigin()}`,
    `worker-src 'self' blob:`,
    `frame-ancestors 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `object-src 'none'`,
    `upgrade-insecure-requests`,
  ];
  return directives.join("; ");
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 1. Auth gate.
  if (PROTECTED_PREFIXES.some((p) => pathname.startsWith(p))) {
    const hasSession =
      req.cookies.has("authjs.session-token") ||
      req.cookies.has("__Secure-authjs.session-token");
    if (!hasSession) {
      const url = req.nextUrl.clone();
      url.pathname = "/signin";
      url.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(url);
    }
  }

  // 2. CSP — production only. In dev we skip it so Next's HMR (which needs
  //    eval + inline) keeps working; test the policy with `pnpm build && start`.
  if (process.env.NODE_ENV !== "production") {
    return NextResponse.next();
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("content-security-policy", csp);
  return res;
}

export const config = {
  // Run on all pages (for the CSP) except API routes, static assets, and the
  // public brand logos. Page-prefix auth gating is handled inside.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|brand).*)"],
};
