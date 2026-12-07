import type { Carrier } from "@prisma/client";

export const carrierNames = { NOVA_POSHTA: "Нова пошта", UKRPOSHTA: "Укрпошта" } as const;
export const isCarrier = (value: unknown): value is Carrier => value === "NOVA_POSHTA" || value === "UKRPOSHTA";
export const locationIdValid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export const BRANCH_LIST_LIMIT = 100;
export const branchListHeader = "Ідентифікатор\tНаселений пункт\tНомер\tАдреса";

export type BranchInput = {
  providerReference: string;
  settlement: string;
  branchNumber?: string;
  address: string;
};

export function normalizeBranch(carrier: Carrier, branch: BranchInput): BranchInput | null {
  const reference = branch.providerReference.trim();
  const settlement = branch.settlement.trim();
  const address = branch.address.trim();
  const branchNumber = branch.branchNumber?.trim() || undefined;
  if (!isCarrier(carrier) || !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,79}$/.test(reference) ||
      (carrier === "NOVA_POSHTA" && !locationIdValid(reference)) ||
      !/^[^\p{Cc}]{2,120}$/u.test(settlement) || !/^[^\p{Cc}]{4,240}$/u.test(address) ||
      (branchNumber && !/^[0-9]{1,12}$/.test(branchNumber))) return null;
  return { providerReference: carrier === "NOVA_POSHTA" ? reference.toLowerCase() : reference, settlement, address, branchNumber };
}

export function parseBranchList(carrier: Carrier, input: string):
  { rows: BranchInput[] } | { error: "format" | "limit" | "duplicate"; line: number } {
  if (input.length > 64_000) return { error: "limit", line: 0 };
  const lines = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  if (lines[0]?.trim() !== branchListHeader) return { error: "format", line: 1 };
  const rows: BranchInput[] = [];
  const seen = new Set<string>();
  for (let index = 1; index < lines.length; index++) {
    if (!lines[index].trim()) continue;
    const columns = lines[index].split("\t");
    if (columns.length !== 4) return { error: "format", line: index + 1 };
    if (rows.length >= BRANCH_LIST_LIMIT) return { error: "limit", line: index + 1 };
    const [providerReference, settlement, branchNumber, address] = columns;
    const row = normalizeBranch(carrier, { providerReference, settlement, branchNumber, address });
    if (!row) return { error: "format", line: index + 1 };
    if (seen.has(row.providerReference)) return { error: "duplicate", line: index + 1 };
    seen.add(row.providerReference);
    rows.push(row);
  }
  return rows.length ? { rows } : { error: "format", line: 2 };
}
