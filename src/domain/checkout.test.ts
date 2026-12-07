import assert from "node:assert/strict";
import test from "node:test";
import { randomBytes, randomUUID } from "node:crypto";
import { makeCheckoutIntent, makeOrderReceipt, makeTrackingAccess, readCheckoutIntent, readOrderReceipt, readTrackingAccess, trackingSeconds } from "../server/checkout.ts";

test("checkout intents and receipts are signed, purpose-bound and expiring", () => {
  const secret = randomBytes(32).toString("hex");
  const id = randomUUID();
  const now = 1_000_000;
  const intent = makeCheckoutIntent({
    locationId: id, locationLabel: "Тестова адреса", termsVersion: "v1",
    lines: [{ variantId: randomUUID(), quantity: 1, expectedPriceKopecks: 15000 }],
  }, secret, now);
  const receipt = makeOrderReceipt(id, secret, now);
  const tracking = makeTrackingAccess(id, secret, now);
  assert.equal(readCheckoutIntent(intent, secret, now)?.lines[0].expectedPriceKopecks, 15000);
  assert.equal(readCheckoutIntent(intent, secret, now + 1_200_000), null);
  assert.equal(readCheckoutIntent(receipt, secret, now), null);
  assert.equal(readOrderReceipt(intent, secret, now), null);
  assert.equal(readOrderReceipt(receipt, secret, now), id);
  assert.equal(readOrderReceipt(receipt, secret, now + 1_800_000), null);
  assert.equal(readTrackingAccess(receipt, secret, now), null);
  assert.equal(readTrackingAccess(tracking, secret, now), id);
  assert.equal(readTrackingAccess(tracking, secret, now + trackingSeconds * 1000), null);
  assert.equal(readOrderReceipt(tracking, secret, now), null);
  const tampered = (intent[0] === "A" ? "B" : "A") + intent.slice(1);
  assert.equal(readCheckoutIntent(tampered, secret, now), null);
});
