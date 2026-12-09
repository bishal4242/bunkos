import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { buildCsp } from "@/lib/security/csp";

/**
 * Edge middleware:
 *  1. Per-request CSP nonce (Next.js reads it from the request header and applies it to its scripts).
 *  2. Supabase session refresh for staff areas (/kitchen, /admin, /staff).
 *  3. Fast redirect of anonymous visitors away from staff areas. Real authorization (role,
 *     active flag, MFA) is enforced server-side in every page, action and API handler.
 */
export async function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, { supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, dev: process.env.NODE_ENV !== "production" });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });
  const path = request.nextUrl.pathname;
  const staffArea = path.startsWith("/kitchen") || path.startsWith("/admin") || path.startsWith("/staff");

  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (staffArea && process.env.NEXT_PUBLIC_SUPABASE_URL && supabaseKey) {
    const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, supabaseKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items) => {
          for (const { name, value } of items) request.cookies.set(name, value);
          response = NextResponse.next({ request: { headers: requestHeaders } });
          for (const { name, value, options } of items) response.cookies.set(name, value, { ...options, httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" });
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    const isAuthPage = path.startsWith("/staff/login");
    if (!data.user && !isAuthPage && (path.startsWith("/kitchen") || path.startsWith("/admin") || path === "/staff/mfa")) {
      const url = request.nextUrl.clone();
      url.pathname = "/staff/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    // Everything except static assets, images, the Stripe webhook (raw body, server-to-server) and health checks.
    { source: "/((?!_next/static|_next/image|favicon.ico|api/payments/webhook|api/health|api/cron).*)" },
  ],
};
