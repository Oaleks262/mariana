import assert from "node:assert/strict";
import test from "node:test";
import { isEligibleDelivery, PAYMENT_METHOD } from "./payment.ts";

test("delivery requires an enabled service with cash on delivery", () => {
  assert.equal(PAYMENT_METHOD, "cash_on_delivery");
  assert.equal(isEligibleDelivery({ enabled: true, cashOnDeliverySupported: true }), true);
  assert.equal(isEligibleDelivery({ enabled: true, cashOnDeliverySupported: false }), false);
  assert.equal(isEligibleDelivery({ enabled: false, cashOnDeliverySupported: true }), false);
});
