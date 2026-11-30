import { getDb } from "@/lib/store";
import { fail, ok, preflight } from "@/lib/mobile-api";
import { bearerIdentity } from "@/lib/mobile-auth";
import { premiumSnapshot } from "@/lib/premium";
import { revenueCatSettings } from "@/lib/revenuecat";

export const dynamic = "force-dynamic";

/**
 * What this learner's account includes, straight from the server.
 *
 * The app uses this to draw the paywall and the locks, never to grant access:
 * the coach and analytics routes check the same row again on every call.
 */
export async function GET(request: Request) {
  const identity = bearerIdentity(request);
  if (!identity) return fail("Sign in.", 401);
  if (identity.role !== "learner") return fail("Memberships belong to learner accounts.", 403);

  const db = getDb();
  const learner = db.learners.find((item) => item.id === identity.sub);
  if (!learner) return fail("That learner account no longer exists.", 401);

  return ok({ ...premiumSnapshot(db, learner.id), storeConfigured: Boolean(revenueCatSettings()) });
}

export function OPTIONS() {
  return preflight();
}
