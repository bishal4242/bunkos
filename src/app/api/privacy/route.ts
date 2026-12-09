import { json, readJson, route } from "@/lib/http";
import { prisma } from "@/lib/database/prisma";
import { assertJson, assertSameOrigin, ipHash } from "@/lib/security/request";
import { enforce } from "@/lib/security/rate-limit";
import { privacyRequestSchema } from "@/lib/validation/schemas";

export const dynamic = "force-dynamic";

/** POST /api/privacy — GDPR access / deletion request, handled by management from the admin. */
export const POST = route("privacy.request", async (req: Request) => {
  assertSameOrigin(req);
  assertJson(req);
  await enforce("privacyRequest", ipHash(req.headers));
  const input = privacyRequestSchema.parse(await readJson(req));
  await prisma.privacyRequest.create({ data: { type: input.type, contactEmail: input.contactEmail, details: input.details ?? null } });
  return json({ ok: true }, { status: 201 });
});
