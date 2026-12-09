/**
 * Content-Security-Policy with a per-request nonce. Stripe.js and Elements (including
 * Apple Pay / Google Pay) need js.stripe.com scripts and Stripe frames; Supabase needs
 * HTTPS + WebSocket connections for auth and Realtime.
 */
export function buildCsp(nonce: string, opts: { supabaseUrl?: string; dev: boolean }): string {
  const supabase = opts.supabaseUrl ? new URL(opts.supabaseUrl) : null;
  const connect = ["'self'", "https://api.stripe.com", "https://maps.googleapis.com", "https://*.ingest.sentry.io", "https://*.ingest.de.sentry.io"];
  if (supabase) connect.push(supabase.origin, `wss://${supabase.host}`);
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", "https://js.stripe.com", "https://*.js.stripe.com", ...(opts.dev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https://*.stripe.com", ...(supabase ? [supabase.origin] : [])],
    "font-src": ["'self'"],
    "connect-src": connect,
    "frame-src": ["https://js.stripe.com", "https://*.js.stripe.com", "https://hooks.stripe.com", "https://pay.google.com"],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "upgrade-insecure-requests": [],
  };
  return Object.entries(directives)
    .map(([k, v]) => (v.length ? `${k} ${v.join(" ")}` : k))
    .join("; ");
}
