import assert from "node:assert/strict";
import test from "node:test";
import { branchListHeader, BRANCH_LIST_LIMIT, parseBranchList } from "./branch-list.ts";

const reference = "0ead60c8-b553-4c39-9236-65af98e858e3";

test("pasted tables accept CRLF, a BOM and an optional branch number", () => {
  const parsed = parseBranchList("NOVA_POSHTA", `\uFEFF${branchListHeader}\r\n${reference.toUpperCase()}\tКиїв\t\tвул. Тестова, 15\r\n`);
  assert.deepEqual(parsed, { rows: [{
    providerReference: reference, settlement: "Київ", branchNumber: undefined, address: "вул. Тестова, 15",
  }] });
});

test("reports malformed and duplicate rows without returning a partial import", () => {
  const first = `${reference}\tКиїв\t12\tвул. Тестова, 15`;
  assert.deepEqual(parseBranchList("NOVA_POSHTA", `${branchListHeader}\n${first}\nпошкоджено`), { error: "format", line: 3 });
  assert.deepEqual(parseBranchList("NOVA_POSHTA", `${branchListHeader}\n${first}\n${first.toUpperCase()}`), { error: "duplicate", line: 3 });
  assert.deepEqual(parseBranchList("UKRPOSHTA", `${branchListHeader}\n${Array.from({ length: BRANCH_LIST_LIMIT + 1 },
    (_, index) => `Ref-${index}\tЛьвів\t\tвул. Тестова, 12`).join("\n")}`), { error: "limit", line: BRANCH_LIST_LIMIT + 2 });
});
