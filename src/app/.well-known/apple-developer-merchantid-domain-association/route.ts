import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Apple Pay domain verification file. Download it from the Stripe Dashboard
 * (Settings → Payment method domains → add the domain) and store its exact contents in the
 * APPLE_PAY_DOMAIN_ASSOCIATION environment variable. Returns 404 until configured.
 */
export async function GET() {
  const content = process.env.APPLE_PAY_DOMAIN_ASSOCIATION;
  if (!content) return new NextResponse("Not configured", { status: 404 });
  return new NextResponse(content, { headers: { "Content-Type": "text/plain", "Cache-Control": "public, max-age=3600" } });
}
