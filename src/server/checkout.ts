import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { locationIdValid } from "./delivery-directory.ts";
import { stagingDemoEnabled } from "./staging-demo.ts";
import { getDatabase } from "./db.ts";
import { activeOwnerTermsVersion } from "./store-launch.ts";

export function checkoutSecret() {
  const key = process.env.STORE_CHECKOUT_SECRET;
  return key && Buffer.byteLength(key) >= 32 ? key : null;
}

export async function checkoutSettings() {
  if (stagingDemoEnabled()) return null;
  const { STORE_CHECKOUT_ENABLED, STORE_TERMS_URL, STORE_PRIVACY_URL, STORE_TERMS_VERSION } = process.env;
  const secret = checkoutSecret();
  if (STORE_CHECKOUT_ENABLED !== "1" || !secret) return null;
  if (process.env.STORE_CHECKOUT_MODE === "owner") {
    const db = getDatabase();
    const termsVersion = db && await activeOwnerTermsVersion(db);
    return termsVersion ? { secret, termsUrl: "/public-offer", privacyUrl: "/privacy", termsVersion, managed: true } : null;
  }
  if (!STORE_TERMS_URL || !STORE_PRIVACY_URL || !STORE_TERMS_VERSION || STORE_TERMS_VERSION.length > 80) return null;
  try {
    for (const link of [STORE_TERMS_URL, STORE_PRIVACY_URL]) {
      const parsed = new URL(link);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
    }
  } catch { return null; }
  const policy = createHash("sha256").update(JSON.stringify([STORE_TERMS_URL, STORE_PRIVACY_URL])).digest("hex").slice(0, 16);
  return {
    secret,
    termsUrl: STORE_TERMS_URL,
    privacyUrl: STORE_PRIVACY_URL,
    termsVersion: `${STORE_TERMS_VERSION}:${policy}`,
    managed: false,
  };
}

export type CheckoutLine = { variantId: string; quantity: number; expectedPriceKopecks: number };
type CheckoutIntent = {
  id: string; locationId: string; locationLabel: string; termsVersion: string; lines: CheckoutLine[]; expires: number;
  promotion?: { code: string; expectedDiscount: number };
};

const sign = (body: string, kind: string, key: string) => createHmac("sha256", key).update(`${kind}:${body}`).digest("base64url");

function seal(value: object, kind: string, key: string) {
  const body = Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${body}.${sign(body, kind, key)}`;
}

function open<T extends { expires: number }>(token: string, kind: string, key: string, now: number): T | null {
  if (token.length > 10_000 || !/^[\w-]+\.[\w-]{43}$/.test(token)) return null;
  const [body, signature] = token.split(".");
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(sign(body, kind, key)))) return null;
  try {
    const value = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
    return value.expires > now ? value : null;
  } catch { return null; }
}

export function makeCheckoutIntent(intent: Omit<CheckoutIntent, "id" | "expires">, key: string, now = Date.now()) {
  return seal({ ...intent, id: randomUUID(), expires: now + 20 * 60_000 }, "intent", key);
}
export function readCheckoutIntent(token: string, key: string, now = Date.now()) {
  return open<CheckoutIntent>(token, "intent", key, now);
}

export const receiptCookie = "vovkun_order_receipt";
export const receiptSeconds = 30 * 60;
export function makeOrderReceipt(id: string, key: string, now = Date.now()) {
  return seal({ id, expires: now + receiptSeconds * 1000 }, "receipt", key);
}
export function readOrderReceipt(token: string, key: string, now = Date.now()) {
  const receipt = open<{ id: string; expires: number }>(token, "receipt", key, now);
  return locationIdValid(receipt?.id) ? receipt!.id : null;
}

export const trackingCookie = "vovkun_recent_tracking";
export const trackingSeconds = 45 * 24 * 3600;
export function makeTrackingAccess(id: string, key: string, now = Date.now()) {
  return seal({ id, expires: now + trackingSeconds * 1000 }, "tracking", key);
}
export function readTrackingAccess(token: string, key: string, now = Date.now()) {
  const value = open<{ id: string; expires: number }>(token, "tracking", key, now);
  return value && locationIdValid(value.id) ? value.id : null;
}

export const guestPhoneKey = (phone: string, key: string) => sign(phone, "rate-limit", key);
