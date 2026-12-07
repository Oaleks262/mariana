import assert from "node:assert/strict";
import test from "node:test";
import { businessDay, codSummary, parseBusinessDay, parseHryvnias } from "./cod-ledger.ts";

test("accepts Ukrainian money formatting and rejects imprecise or out-of-range values", () => {
  assert.equal(parseHryvnias(" 625,10 "), 62510);
  assert.equal(parseHryvnias("0.2"), 20);
  for (const value of ["3.999", "1e3", "-1", "21474836.48", ""]) assert.equal(parseHryvnias(value), null);
});

test("uses the Kyiv calendar day and rejects impossible or future dates", () => {
  const now = new Date("2026-12-07T22:10:00Z");
  assert.equal(businessDay(now), "2026-12-08");
  assert.ok(parseBusinessDay("2026-12-08", now));
  assert.equal(parseBusinessDay("2026-12-09", now), null);
  assert.equal(parseBusinessDay("2026-02-30", now), null);
});

test("separates net deposits, deductions and differences from expected collection", () => {
  assert.deepEqual(codSummary(12500, null, []), { net: 0, deductions: 0, outstanding: null, discrepancy: null });
  assert.deepEqual(codSummary(12500, 12000, [{ settledKopecks: 5800, deductedKopecks: 200 }]),
    { net: 5800, deductions: 200, outstanding: 6000, discrepancy: -500 });
});
