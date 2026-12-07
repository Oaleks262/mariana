import assert from "node:assert/strict";
import test from "node:test";
import { deliveryIssue, type Destination } from "./shipping.ts";

const now = new Date("2026-12-07T12:00:00Z");
const locker: Destination = {
  carrier: "NOVA_POSHTA", reference: "fixture", method: "locker", address: "Тестова адреса",
  enabled: true, cashOnDelivery: "verified", verifiedUntil: new Date(now.getTime() + 60_000),
  limits: { maxWeightGrams: 1000, maxDimensionsMm: [200, 300, 400] },
};
const parcel = { weightGrams: 950, dimensionsMm: [400, 200, 300] as const };

test("blocks unknown cash on delivery and expired destinations", () => {
  assert.equal(deliveryIssue({ ...locker, cashOnDelivery: "unknown" }, parcel, now), "cash-on-delivery");
  assert.equal(deliveryIssue({ ...locker, verifiedUntil: now }, parcel, now), "unverified");
});

test("uses boxed weight and dimensions and allows rotation", () => {
  assert.equal(deliveryIssue(locker, parcel, now), null);
  assert.equal(deliveryIssue(locker, { ...parcel, weightGrams: 1001 }, now), "size");
  assert.equal(deliveryIssue(locker, { ...parcel, dimensionsMm: [401, 200, 300] }, now), "size");
  assert.equal(deliveryIssue({ ...locker, limits: undefined }, parcel, now), "size");
});
