import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, mutate } from "@/lib/store";
import { upsertMembership } from "@/lib/premium";
import { membershipFromEvent, type RevenueCatEvent } from "@/lib/revenuecat";

export const dynamic = "force-dynamic";

/**
 * RevenueCat's server-to-server events.
 *
 * A renewal that happens while nobody opens the app still has to extend the
 * membership, and a refund has to end it. Both arrive here. The endpoint is
 * disabled until REVENUECAT_WEBHOOK_TOKEN is set, and the token is compared in
 * constant time because it is the only thing standing between the internet and
 * a write to a learner's account.
 */
function authorised(request: Request): boolean {
  const expected = (process.env.REVENUECAT_WEBHOOK_TOKEN || "").trim();
  if (!expected) return false;
  const header = request.headers.get("authorization") || "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!(process.env.REVENUECAT_WEBHOOK_TOKEN || "").trim()) {
    return NextResponse.json({ ok: false, error: "Webhook is not configured." }, { status: 503 });
  }
  if (!authorised(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  let body: { event?: RevenueCatEvent };
  try {
    body = (await request.json()) as { event?: RevenueCatEvent };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  const event = body.event;
  if (!event?.app_user_id) {
    return NextResponse.json({ ok: false, error: "Event has no app user id." }, { status: 400 });
  }

  const db = getDb();
  const learner = db.learners.find(
    (item) =>
      item.id === event.app_user_id ||
      item.email.toLowerCase() === String(event.app_user_id).toLowerCase(),
  );
  if (!learner) return NextResponse.json({ ok: true, ignored: true });

  const membership = membershipFromEvent(event, learner.id);
  if (!membership) return NextResponse.json({ ok: true, ignored: true });

  await mutate((database) => upsertMembership(database, membership));
  return NextResponse.json({ ok: true, stored: true, learnerId: learner.id, status: membership.status });
}
