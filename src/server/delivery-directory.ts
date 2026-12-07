import { randomUUID } from "node:crypto";
import { Prisma, type Carrier, type PrismaClient } from "@prisma/client";
import { BRANCH_LIST_LIMIT, locationIdValid, normalizeBranch, type BranchInput } from "../domain/branch-list.ts";
export { carrierNames, isCarrier, locationIdValid } from "../domain/branch-list.ts";

export async function findVerifiedBranches(db: PrismaClient, input: { carrier: Carrier; settlement: string; branchQuery?: string; page?: number; now?: Date }) {
  const settlement = input.settlement.trim();
  const page = input.page ?? 1;
  if (settlement.length < 2 || settlement.length > 80 || !Number.isInteger(page) || page < 1 || page > 100) return [];
  const needle = settlement.toLocaleLowerCase("uk");
  const branch = input.branchQuery?.trim().toLocaleLowerCase("uk") ?? "";
  if (branch.length > 80) return [];
  const branchFilter = branch ? Prisma.sql`AND ("branchNumber" = ${branch} OR strpos(lower(address COLLATE "und-x-icu"), ${branch}) > 0)` : Prisma.empty;
  return db.$queryRaw<{ id: string; settlement: string; address: string; branchNumber: string | null }[]>`
    SELECT id, settlement, address, "branchNumber" FROM "ShippingLocation"
    WHERE carrier = ${input.carrier}::"Carrier" AND enabled AND "cashOnDelivery"
      AND "verifiedById" IS NOT NULL AND "verifiedUntil" > ${input.now ?? new Date()}
      AND strpos(lower(settlement COLLATE "und-x-icu"), ${needle}) > 0
    ${branchFilter}
    ORDER BY settlement, address, id LIMIT 11 OFFSET ${(page - 1) * 10}
  `;
}

export function verifiedBranchWhere(id: string, carrier: Carrier, now = new Date()): Prisma.ShippingLocationWhereInput {
  return { id, carrier, enabled: true, cashOnDelivery: true, verifiedById: { not: null }, verifiedUntil: { gt: now } };
}

export async function listDeliverySettlements(db: PrismaClient, carrier: Carrier, now = new Date()) {
  return db.$queryRaw<{ settlement: string }[]>`
    SELECT DISTINCT settlement FROM "ShippingLocation"
    WHERE carrier = ${carrier}::"Carrier" AND enabled AND "cashOnDelivery"
      AND "verifiedById" IS NOT NULL AND "verifiedUntil" > ${now}
    ORDER BY settlement LIMIT 100
  `;
}

export async function saveVerifiedBranches(db: PrismaClient, actorId: string, input: {
  carrier: Carrier; branches: BranchInput[]; evidence: string; verificationDays?: number;
}, now = new Date()) {
  const { carrier, branches } = input;
  const evidence = input.evidence.trim();
  const days = input.verificationDays ?? 1;
  if (![1, 7, 30].includes(days)) return null;
  if (!branches.length || branches.length > BRANCH_LIST_LIMIT || !/^[^\p{Cc}]{8,300}$/u.test(evidence)) return null;
  const normalized = branches.map(branch => normalizeBranch(carrier, branch));
  if (normalized.some(branch => !branch)) return null;
  const unique = normalized.filter(branch => branch !== null).sort((a, b) => a.providerReference.localeCompare(b.providerReference));
  if (new Set(unique.map(branch => branch.providerReference)).size !== unique.length) return null;
  const verifiedUntil = new Date(now.getTime() + days * 24 * 3_600_000);

  return db.$transaction(async tx => {
    const actor = await tx.adminUser.findFirst({ where: { id: actorId, role: "OWNER", enabled: true }, select: { id: true } });
    if (!actor) return null;
    const values = unique.map(branch => Prisma.sql`(
      ${randomUUID()}::uuid, ${carrier}::"Carrier", ${branch.providerReference}, ${branch.settlement},
      ${branch.address}, ${branch.branchNumber ?? null}, true, true, ${verifiedUntil}, ${actor.id}::uuid
    )`);
    const locations = await tx.$queryRaw<{ id: string; settlement: string; address: string; providerReference: string; verifiedUntil: Date }[]>`
      INSERT INTO "ShippingLocation" (
        id, carrier, "providerReference", settlement, address, "branchNumber", enabled, "cashOnDelivery", "verifiedUntil", "verifiedById"
      ) VALUES ${Prisma.join(values)}
      ON CONFLICT (carrier, "providerReference") DO UPDATE SET
        settlement = EXCLUDED.settlement, address = EXCLUDED.address, "branchNumber" = EXCLUDED."branchNumber",
        enabled = true, "cashOnDelivery" = true, "verifiedUntil" = EXCLUDED."verifiedUntil", "verifiedById" = EXCLUDED."verifiedById"
      RETURNING id, settlement, address, "providerReference", "verifiedUntil"
    `;
    await tx.adminAudit.createMany({
      data: locations.map(location => ({
        userId: actor.id, action: "delivery.branch.verify", targetId: location.id,
        changes: { carrier, providerReference: location.providerReference, evidence, verifiedUntil: verifiedUntil.toISOString() },
      })),
    });
    return locations;
  });
}

export async function saveVerifiedBranch(db: PrismaClient, actorId: string, input: BranchInput & {
  carrier: Carrier; evidence: string; verificationDays?: number;
}, now = new Date()) {
  const result = await saveVerifiedBranches(db, actorId, {
    carrier: input.carrier, evidence: input.evidence, branches: [input], verificationDays: input.verificationDays,
  }, now);
  return result?.[0] ?? null;
}

export async function disableVerifiedBranch(db: PrismaClient, actorId: string, id: string) {
  if (!locationIdValid(id)) return false;
  return db.$transaction(async tx => {
    const actor = await tx.adminUser.findFirst({ where: { id: actorId, role: "OWNER", enabled: true }, select: { id: true } });
    if (!actor) return false;
    const updated = await tx.shippingLocation.updateMany({ where: { id, enabled: true }, data: { enabled: false } });
    if (!updated.count) return false;
    await tx.adminAudit.create({
      data: { userId: actor.id, action: "delivery.branch.disable", targetId: id, changes: {} },
    });
    return true;
  });
}
