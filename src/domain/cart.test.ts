import assert from "node:assert/strict";
import test from "node:test";
import { cartLines, parseCart } from "./cart.ts";

test("unknown products and out-of-range quantities are ignored", () => {
  assert.deepEqual(parseCart('{"tysha":2,"arka":21,"fake":1,"nabir":"2"}'), { tysha: 2 });
  assert.deepEqual(parseCart("invalid"), {});
});

test("cart lines use catalog prices, not cookie prices", () => {
  const [line] = cartLines(parseCart('{"tysha":2,"kopecks":1}'));
  assert.equal(line.lineTotal, 250000);
});
