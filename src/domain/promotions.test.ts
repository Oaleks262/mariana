import assert from "node:assert/strict";
import test from "node:test";
import { promoCode, promotionDiscount } from "./promotions.ts";

const now = new Date("2026-12-07T12:00:00Z");
const promo = { active: true, endsAt: new Date(now.getTime() + 60000), minimum: 1000, usageLimit: 1, used: 0, fixedKopecks: null, basisPoints: 1500 };

test("calculates discounts in integer kopecks and preserves positive COD", () => {
  assert.equal(promoCode(" gift-12 "), "GIFT-12");
  assert.equal(promotionDiscount(promo, 12345, now), 1851);
  assert.equal(promotionDiscount({ ...promo, fixedKopecks: 1500, basisPoints: null }, 1000, now), 999);
});

test("rejects invalid, expired, exhausted or ineligible promotions", () => {
  assert.equal(promoCode("подарунок"), null);
  assert.equal(promotionDiscount(promo, 999, now), null);
  assert.equal(promotionDiscount({ ...promo, used: 1 }, 2000, now), null);
  assert.equal(promotionDiscount({ ...promo, endsAt: now }, 2000, now), null);
});
