import type { Database, Membership } from "./types";

/**
 * AthenIQ Plus.
 *
 * The app is free: anyone can browse the catalog, enroll in a free course,
 * read every lesson, keep progress and collect certificates. Plus is a
 * subscription for the things a phone can do that a notebook cannot: keeping
 * the whole library offline, an AI study coach, and study analytics.
 *
 * Entitlement is decided here, on the server, from a membership row. The phone
 * never sends a plan: it asks who it is, and this module answers. A client that
 * claims to be a subscriber without a row is simply a free account.
 */

export type Plan = "free" | "plus";

export const PLUS = {
  entitlementId: "plus",
  monthlyProductId: "institute.atheniq.plus.monthly",
  yearlyProductId: "institute.atheniq.plus.yearly",
} as const;

/** The product ids the stores and the phone both use. */
export const PLUS_PRODUCTS = [
  { id: PLUS.monthlyProductId, label: "AthenIQ Plus · monthly", period: "month" },
  { id: PLUS.yearlyProductId, label: "AthenIQ Plus · yearly", period: "year" },
] as const;

/** How many courses a free account may keep on the device at once. */
export const FREE_OFFLINE_COURSES = 1;

export interface PremiumSnapshot {
  plan: Plan;
  status: "free" | "active" | "granted" | "expired" | "refunded";
  source: Membership["store"] | null;
  productId: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  features: {
    /** null means no limit. */
    offlineCourses: number | null;
    coach: boolean;
    analytics: boolean;
    priorityReview: boolean;
  };
  offline: { used: number; limit: number | null };
  products: { id: string; label: string; period: string }[];
}

/**
 * A paid row is only a membership while it has not lapsed. A grant without an
 * expiry is a registrar's decision and stays until the registrar revokes it.
 */
function active(membership: Membership | null, now: Date): boolean {
  if (!membership) return false;
  if (membership.status !== "active" && membership.status !== "granted") return false;
  return membership.expiresAt === null || Date.parse(membership.expiresAt) > now.getTime();
}

export function membershipOf(db: Database, learnerId: string): Membership | null {
  return (db.memberships ?? []).find((row) => row.learnerId === learnerId) ?? null;
}

export function isPlus(db: Database, learnerId: string, now = new Date()): boolean {
  return active(membershipOf(db, learnerId), now);
}

/** Distinct courses this learner has downloaded, newest record per course. */
export function offlineCourseIds(db: Database, learnerId: string): string[] {
  const ids = (db.downloads ?? [])
    .filter((row) => row.learnerId === learnerId)
    .map((row) => row.courseId);
  return [...new Set(ids)];
}

/**
 * Whether another download may start. Re-downloading a course the learner
 * already keeps offline never counts twice, so a free account is not punished
 * for refreshing the one it has.
 */
export function downloadAllowed(
  db: Database,
  learnerId: string,
  courseId: string,
  now = new Date(),
): boolean {
  if (isPlus(db, learnerId, now)) return true;
  const kept = offlineCourseIds(db, learnerId);
  return kept.includes(courseId) || kept.length < FREE_OFFLINE_COURSES;
}

export function recordDownload(
  db: Database,
  learnerId: string,
  courseId: string,
  now = new Date(),
): void {
  if (!Array.isArray(db.downloads)) db.downloads = [];
  const at = now.toISOString();
  const existing = db.downloads.find((row) => row.learnerId === learnerId && row.courseId === courseId);
  if (existing) existing.at = at;
  else db.downloads.push({ learnerId, courseId, at });
}

export function premiumSnapshot(db: Database, learnerId: string, now = new Date()): PremiumSnapshot {
  const membership = membershipOf(db, learnerId);
  const plus = active(membership, now);
  const used = offlineCourseIds(db, learnerId).length;
  return {
    plan: plus ? "plus" : "free",
    status: membership ? (plus ? membership.status : "expired") : "free",
    source: membership?.store ?? null,
    productId: membership?.productId ?? null,
    startedAt: membership?.startedAt ?? null,
    expiresAt: membership?.expiresAt ?? null,
    features: {
      offlineCourses: plus ? null : FREE_OFFLINE_COURSES,
      coach: plus,
      analytics: plus,
      priorityReview: plus,
    },
    offline: { used, limit: plus ? null : FREE_OFFLINE_COURSES },
    products: PLUS_PRODUCTS.map(({ id, label, period }) => ({ id, label, period })),
  };
}

/** One row per learner: a renewal replaces the row it renews. */
export function upsertMembership(db: Database, next: Membership): void {
  if (!Array.isArray(db.memberships)) db.memberships = [];
  const index = db.memberships.findIndex((row) => row.learnerId === next.learnerId);
  if (index === -1) db.memberships.push(next);
  else db.memberships[index] = next;
}

/**
 * Who holds Plus right now, as lookup keys: `id:<learnerId>` and
 * `email:<lower-case address>`.
 *
 * Both are kept because the records a registrar works from carry an address
 * rather than the learner id — an award, a purchase or a request names the
 * person by email. One pass over the memberships keeps the queue's sort from
 * turning into a lookup per row.
 */
export function plusLearnerKeys(db: Database, now = new Date()): Set<string> {
  const keys = new Set<string>();
  for (const membership of db.memberships ?? []) {
    if (!active(membership, now)) continue;
    keys.add(`id:${membership.learnerId}`);
    const learner = (db.learners ?? []).find((row) => row.id === membership.learnerId);
    if (learner) keys.add(`email:${learner.email.toLowerCase()}`);
  }
  return keys;
}

/** Whether this person is named by the keys `plusLearnerKeys` returns. */
export function isPlusLearner(
  keys: Set<string>,
  who: { id?: string | null; email: string },
): boolean {
  if (who.id && keys.has(`id:${who.id}`)) return true;
  return keys.has(`email:${who.email.toLowerCase()}`);
}

/**
 * The registrar's queue order: Plus members first, then everyone else, each
 * group in the order it arrived in.
 *
 * This is the one thing the paywall promises that only the console can deliver:
 * a member's certificate request is seen before a free account's. It is a
 * tie-breaker, not a bypass — the award still needs the same evidence, the same
 * registrar and the same signature.
 */
export function plusFirst<T>(
  db: Database,
  rows: readonly T[],
  learnerOf: (row: T) => { id?: string | null; email: string },
  now = new Date(),
): T[] {
  const keys = plusLearnerKeys(db, now);
  const head: T[] = [];
  const tail: T[] = [];
  for (const row of rows) (isPlusLearner(keys, learnerOf(row)) ? head : tail).push(row);
  return [...head, ...tail];
}
