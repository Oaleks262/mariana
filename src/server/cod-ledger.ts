import type { Prisma, PrismaClient } from "@prisma/client";
import { businessDay, codSummary, parseBusinessDay } from "../domain/cod-ledger.ts";
import { locationIdValid } from "../domain/branch-list.ts";

type Result = "saved" | "permission" | "invalid" | "state" | "conflict" | "amount";
const isAmount = (value: number) => Number.isInteger(value) && value >= 0 && value <= 2_147_483_647;

async function lockLedger(tx: Prisma.TransactionClient, actorId: string, orderId: string) {
  const owner = await tx.adminUser.findFirst({
    where: { id: actorId, enabled: true, role: "OWNER" }, select: { id: true },
  });
  if (!owner) return { ok: false, result: "permission" } as const;
  await tx.$queryRaw`SELECT "orderId" FROM "CashOnDeliveryRecord" WHERE "orderId" = ${orderId}::uuid FOR UPDATE`;
  const record = await tx.cashOnDeliveryRecord.findUnique({
    where: { orderId },
    include: { order: { select: { status: true, carrier: true, shipment: { select: { dispatchedAt: true } } } } },
  });
  if (!record || record.order.status !== "SHIPPED" || !record.order.shipment) return { ok: false, result: "state" } as const;
  return { ok: true, record, earliest: businessDay(record.order.shipment.dispatchedAt) } as const;
}

export async function recordCollection(db: PrismaClient, actorId: string, input: {
  orderId: string; amount: number; day: string;
}, now = new Date()): Promise<Result> {
  const date = parseBusinessDay(input.day, now);
  if (!locationIdValid(input.orderId) || !isAmount(input.amount) || !input.amount || !date) return "invalid";
  return db.$transaction<Result>(async tx => {
    const ledger = await lockLedger(tx, actorId, input.orderId);
    if (!ledger.ok) return ledger.result;
    if (input.day < ledger.earliest) return "invalid";
    const { record } = ledger;
    if (record.collectedKopecks !== null) {
      return record.collectedKopecks === input.amount && record.collectedAt?.getTime() === date.getTime() ? "saved" : "conflict";
    }
    await tx.cashOnDeliveryRecord.update({
      where: { orderId: input.orderId }, data: { collectedKopecks: input.amount, collectedAt: date },
    });
    await tx.adminAudit.create({
      data: { userId: actorId, action: "cod.collect", targetId: input.orderId, changes: { amount: input.amount, day: input.day } },
    });
    return "saved";
  });
}

export async function recordPayout(db: PrismaClient, actorId: string, input: {
  orderId: string; amount: number; deductions: number; deductionNote: string; reference: string; day: string;
}, now = new Date()): Promise<Result> {
  const date = parseBusinessDay(input.day, now);
  const reference = input.reference.trim().toUpperCase();
  const note = input.deductionNote.trim();
  if (!locationIdValid(input.orderId) || !date || !isAmount(input.amount) || !input.amount ||
      !isAmount(input.deductions) || !/^[\p{L}\p{N}./:_ -]{3,80}$/u.test(reference) ||
      (input.deductions > 0 && !/^[^\p{Cc}]{3,240}$/u.test(note))) return "invalid";
  return db.$transaction<Result>(async tx => {
    const ledger = await lockLedger(tx, actorId, input.orderId);
    if (!ledger.ok) return ledger.result;
    const { record } = ledger;
    if (record.collectedKopecks === null || !record.collectedAt) return "state";
    if (input.day < businessDay(record.collectedAt)) return "invalid";
    const carrier = record.order.carrier;
    const key = { carrier, reference, orderId: input.orderId };
    const previous = await tx.settlement.findUnique({ where: { carrier_reference_orderId: key } });
    const deductionNote = input.deductions ? note : null;
    if (previous) return previous.settledKopecks === input.amount && previous.deductedKopecks === input.deductions &&
      previous.settledAt.getTime() === date.getTime() && previous.deductionNote === deductionNote ? "saved" : "conflict";

    const settlements = await tx.settlement.findMany({ where: { orderId: input.orderId }, select: { settledKopecks: true, deductedKopecks: true } });
    const { outstanding } = codSummary(record.expectedKopecks, record.collectedKopecks, settlements);
    if (outstanding === null || input.amount + input.deductions > outstanding) return "amount";
    const entry = await tx.settlement.create({
      data: { ...key, settledKopecks: input.amount, deductedKopecks: input.deductions, deductionNote, settledAt: date },
    });
    await tx.adminAudit.create({
      data: { userId: actorId, action: "cod.payout", targetId: input.orderId,
        changes: { settlementId: entry.id, amount: input.amount, deductions: input.deductions, day: input.day } },
    });
    return "saved";
  });
}
