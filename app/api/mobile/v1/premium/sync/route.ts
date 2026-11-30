import { getDb, mutate } from "@/lib/store";
import { fail, ok, preflight } from "@/lib/mobile-api";
import { bearerIdentity } from "@/lib/mobile-auth";
import { membershipOf, premiumSnapshot, upsertMembership } from "@/lib/premium";
import {
  fetchSubscriber,
  membershipFromSubscriber,
  revenueCatSettings,
} from "@/lib/revenuecat";

export const dynamic = "force-dynamic";

/**
 * Called after a purchase, a restore, or a cold launch.
 *
 * The phone sends no receipt and no plan. We ask RevenueCat what this learner
 * owns, with a key that never leaves the server, and store the answer. If the
 * store side is not configured the route refuses rather than pretending: a
 * client cannot mint its own subscription.
 */
export async function POST(request: Request) {
  const identity = bearerIdentity(request);
  if (!identity) return fail("Sign in.", 401);
  if (identity.role !== "learner") return fail("Memberships belong to learner accounts.", 403);

  const settings = revenueCatSettings();
  if (!settings) {
    return fail("In-app purchases are not configured on this server yet.", 503, { storeConfigured: false });
  }

  const db = getDb();
  const learner = db.learners.find((item) => item.id === identity.sub);
  if (!learner) return fail("That learner account no longer exists.", 401);

  let lookup;
  try {
    lookup = await fetchSubscriber(learner.id, settings);
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "The store could not be reached. Try again.",
      502,
      { storeConfigured: true },
    );
  }

  const membership = membershipFromSubscriber(learner.id, lookup, settings);
  await mutate((database) => {
    if (membership) {
      upsertMembership(database, membership);
      return;
    }
    // No entitlement at RevenueCat: a lapsed subscription ends here, but a
    // registrar's grant is not something a store lookup can take away.
    const existing = membershipOf(database, learner.id);
    if (existing && existing.store !== "granted") {
      existing.status = "expired";
      existing.updatedAt = new Date().toISOString();
    }
  });

  return ok({ ...premiumSnapshot(getDb(), learner.id), storeConfigured: true });
}

export function OPTIONS() {
  return preflight();
}
