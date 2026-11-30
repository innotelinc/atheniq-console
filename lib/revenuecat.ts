import type { Membership } from "./types";

/** Matches `PLUS.entitlementId`; kept local so this module stands alone. */
const DEFAULT_ENTITLEMENT_ID = "plus";

/**
 * RevenueCat is the receipt layer: the stores verify a purchase, RevenueCat
 * keeps the subscription, and this server reads the result with a secret key.
 *
 * The phone never tells us it is subscribed. It asks us to sync; we ask
 * RevenueCat; the entitlement in the answer is the only thing that becomes a
 * membership row. Without REVENUECAT_SECRET_KEY the sync route says so and
 * grants nothing, which is the safe default for a deployment that has not
 * finished store setup.
 */

export interface RevenueCatSettings {
  apiKey: string;
  entitlementId: string;
  baseUrl: string;
}

export function revenueCatSettings(env: NodeJS.ProcessEnv = process.env): RevenueCatSettings | null {
  const apiKey = (env.REVENUECAT_SECRET_KEY || "").trim();
  if (!apiKey) return null;
  return {
    apiKey,
    entitlementId: (env.REVENUECAT_ENTITLEMENT_ID || DEFAULT_ENTITLEMENT_ID).trim(),
    baseUrl: (env.REVENUECAT_BASE_URL || "https://api.revenuecat.com").replace(/\/+$/, ""),
  };
}

export interface RevenueCatEntitlement {
  expires_date?: string | null;
  purchase_date?: string | null;
  product_identifier?: string | null;
}

export interface RevenueCatSubscriber {
  entitlements?: Record<string, RevenueCatEntitlement | null>;
}

export interface SubscriberLookup {
  subscriber: RevenueCatSubscriber | null;
}

/** An unknown subscriber is 404, which is simply "no purchases yet". */
export async function fetchSubscriber(
  learnerId: string,
  settings: RevenueCatSettings,
  fetchImpl: typeof fetch = fetch,
): Promise<SubscriberLookup> {
  const response = await fetchImpl(`${settings.baseUrl}/v1/subscribers/${encodeURIComponent(learnerId)}`, {
    headers: { authorization: `Bearer ${settings.apiKey}`, accept: "application/json" },
    cache: "no-store",
  });
  if (response.status === 404) return { subscriber: null };
  if (!response.ok) throw new Error(`RevenueCat answered ${response.status}`);
  const body = (await response.json()) as { subscriber?: RevenueCatSubscriber };
  return { subscriber: body.subscriber ?? null };
}

export function membershipFromSubscriber(
  learnerId: string,
  lookup: SubscriberLookup,
  settings: RevenueCatSettings,
  now = new Date(),
): Membership | null {
  const entitlement = lookup.subscriber?.entitlements?.[settings.entitlementId] ?? null;
  if (!entitlement) return null;
  const expiresAt = entitlement.expires_date ? new Date(entitlement.expires_date).toISOString() : null;
  const startedAt = entitlement.purchase_date
    ? new Date(entitlement.purchase_date).toISOString()
    : now.toISOString();
  const current = expiresAt === null || Date.parse(expiresAt) > now.getTime();
  return {
    learnerId,
    plan: "plus",
    status: current ? "active" : "expired",
    store: "revenuecat",
    productId: entitlement.product_identifier ?? null,
    originalTransactionId: null,
    startedAt,
    expiresAt,
    updatedAt: now.toISOString(),
    lastEventId: null,
  };
}

/** The shape RevenueCat posts to a webhook. */
export interface RevenueCatEvent {
  id?: string;
  type?: string;
  app_user_id?: string;
  product_id?: string | null;
  purchased_at_ms?: number | null;
  expiration_at_ms?: number | null;
  original_transaction_id?: string | null;
  store?: string | null;
}

/**
 * Renewals, expirations and refunds arrive here. A cancellation only turns off
 * auto-renew: the learner keeps what they paid for until `expiration_at_ms`.
 */
export function membershipFromEvent(
  event: RevenueCatEvent,
  learnerId: string,
  now = new Date(),
): Membership | null {
  const type = (event.type || "").toUpperCase();
  if (!type) return null;
  const refunded = type === "REFUND";
  const expired = type === "EXPIRATION" || type === "SUBSCRIPTION_PAUSED";
  const expiresAt =
    typeof event.expiration_at_ms === "number" ? new Date(event.expiration_at_ms).toISOString() : null;
  const startedAt =
    typeof event.purchased_at_ms === "number" ? new Date(event.purchased_at_ms).toISOString() : now.toISOString();
  const store =
    event.store === "APP_STORE" ? "app_store" : event.store === "PLAY_STORE" ? "play_store" : "revenuecat";
  return {
    learnerId,
    plan: "plus",
    status: refunded ? "refunded" : expired ? "expired" : "active",
    store,
    productId: event.product_id ?? null,
    originalTransactionId: event.original_transaction_id ?? null,
    startedAt,
    expiresAt,
    updatedAt: now.toISOString(),
    lastEventId: event.id ?? null,
  };
}
