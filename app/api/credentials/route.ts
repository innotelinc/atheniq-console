import { getDb } from "@/lib/store";
import { awardCredential, AWARD_TYPES, type AwardRequest } from "@/lib/award";
import { fail, ok, readBody, str } from "@/lib/api";
import { allowed, currentActor } from "@/lib/current-staff";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  return ok(db.credentials.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

/**
 * Award a credential from the registrar console.
 *
 * The work itself is `lib/award.ts`, shared with the service-authenticated route
 * the AthenIQ bridge calls, so an AI-classroom completion and a registrar's
 * click run exactly the same eligibility checks and the same Signara flow.
 */
export async function POST(request: Request) {
  const body = (await readBody<AwardRequest>(request)) ?? {};
  const type = str(body.type);
  const subjectRef = str(body.subjectRef);

  if (!AWARD_TYPES.includes(type as (typeof AWARD_TYPES)[number])) {
    return fail("Choose a credential type.");
  }
  if (!subjectRef) return fail("Choose what the award is for.");
  if (!(await allowed("award"))) {
    return fail("Only a registrar can award credentials.", 403);
  }

  const actor = await currentActor();
  const result = await awardCredential(body, actor);
  if (!result.ok) return fail(result.error, result.status);
  return ok(result.credential, 201);
}
