import type { Prisma, PrismaClient } from "@prisma/client";
import { locationIdValid } from "../domain/branch-list.ts";
import { returnReservedInventory } from "./orders.ts";
import { businessDay, parseBusinessDay } from "../domain/cod-ledger.ts";

type Result = "saved" | "invalid" | "state" | "quantity" | "permission" | "conflict";
const isOwner = (tx: Prisma.TransactionClient, id: string) =>
  tx.adminUser.findFirst({ where: { id, enabled: true, role: "OWNER" }, select: { id: true } });

async function lockOrder(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${id}::uuid FOR UPDATE`;
}

export async function cancelBeforeDispatch(db: PrismaClient, actorId: string, orderId: string, reason: string): Promise<Result> {
  const note = reason.trim();
  if (!locationIdValid(orderId) || !/^[^\p{Cc}]{3,500}$/u.test(note)) return "invalid";
  return db.$transaction<Result>(async tx => {
    if (!await isOwner(tx, actorId)) return "permission";
    const changed = await tx.order.updateMany({
      where: { id: orderId, status: { in: ["NEW", "CONFIRMED"] }, shipment: null },
      data: { status: "CANCELLED" },
    });
    if (!changed.count) return "state";
    await returnReservedInventory(tx, orderId);
    await tx.adminAudit.create({
      data: { userId: actorId, action: "order.cancel", targetId: orderId, changes: { reason: note } },
    });
    return "saved";
  });
}

export async function openReturn(db: PrismaClient, actorId: string, input: {
  id: string; orderId: string; reason: string; lines: { itemId: string; quantity: number }[];
}): Promise<Result> {
  const reason = input.reason.trim();
  if (!locationIdValid(input.id) || !locationIdValid(input.orderId) || !/^[^\p{Cc}]{3,500}$/u.test(reason) ||
      !input.lines.length || input.lines.length > 50 ||
      input.lines.some(line => !locationIdValid(line.itemId) || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20)) return "invalid";
  const lines = input.lines.map(line => ({ ...line, itemId: line.itemId.toLowerCase() }));
  if (new Set(lines.map(line => line.itemId)).size !== lines.length) return "invalid";
  return db.$transaction<Result>(async tx => {
    if (!await isOwner(tx, actorId)) return "permission";
    await lockOrder(tx, input.orderId);
    const existing = await tx.returnCase.findUnique({ where: { id: input.id }, include: { lines: true } });
    if (existing) return existing.orderId === input.orderId && existing.reason === reason && existing.lines.length === lines.length &&
      lines.every(line => existing.lines.some(row => row.orderItemId === line.itemId && row.quantity === line.quantity)) ? "saved" : "conflict";
    const order = await tx.order.findFirst({
      where: { id: input.orderId, status: "SHIPPED", shipment: { isNot: null } },
      select: { items: { select: { id: true, quantity: true, returnedLines: { select: { quantity: true } } } } },
    });
    if (!order) return "state";
    const items = new Map(order.items.map(item => [item.id, item]));
    for (const line of lines) {
      const item = items.get(line.itemId);
      if (!item || line.quantity > item.quantity - item.returnedLines.reduce((sum, row) => sum + row.quantity, 0)) return "quantity";
    }
    await tx.returnCase.create({
      data: { id: input.id, orderId: input.orderId, reason, lines: { create: lines.map(line => ({ orderItemId: line.itemId, quantity: line.quantity })) } },
    });
    await tx.adminAudit.create({
      data: { userId: actorId, action: "return.open", targetId: input.orderId, changes: { returnId: input.id } },
    });
    return "saved";
  });
}

export async function inspectReturn(db: PrismaClient, actorId: string, input: {
  id: string; orderId: string; resalable: Record<string, number>;
}): Promise<Result> {
  if (!locationIdValid(input.id) || !locationIdValid(input.orderId)) return "invalid";
  return db.$transaction<Result>(async tx => {
    if (!await isOwner(tx, actorId)) return "permission";
    await lockOrder(tx, input.orderId);
    const entry = await tx.returnCase.findFirst({
      where: { id: input.id, orderId: input.orderId },
      include: { lines: { include: { orderItem: { select: { variantId: true } } }, orderBy: { orderItem: { variantId: "asc" } } } },
    });
    if (!entry) return "state";
    if (Object.keys(input.resalable).length !== entry.lines.length || entry.lines.some(line => {
      const value = input.resalable[line.orderItemId];
      return !Number.isInteger(value) || value < 0 || value > line.quantity;
    })) return "quantity";
    if (entry.inspectedAt) {
      return entry.lines.every(line => line.resalable === input.resalable[line.orderItemId]) ? "saved" : "conflict";
    }
    for (const line of entry.lines) {
      const resalable = input.resalable[line.orderItemId];
      await tx.returnLine.update({
        where: { caseId_orderItemId: { caseId: entry.id, orderItemId: line.orderItemId } }, data: { resalable },
      });
      if (resalable) await tx.productVariant.update({
        where: { id: line.orderItem.variantId }, data: { availableQuantity: { increment: resalable } },
      });
    }
    await tx.returnCase.update({ where: { id: entry.id }, data: { inspectedAt: new Date() } });
    await tx.adminAudit.create({
      data: { userId: actorId, action: "return.inspect", targetId: input.orderId, changes: { returnId: entry.id, resalable: input.resalable } },
    });
    return "saved";
  });
}

export async function recordManualRefund(db: PrismaClient, actorId: string, input: {
  caseId: string; orderId: string; amount: number; reference: string; day: string;
}, now = new Date()): Promise<Result> {
  const reference = input.reference.trim().toUpperCase();
  const refundedAt = parseBusinessDay(input.day, now);
  if (!locationIdValid(input.caseId) || !locationIdValid(input.orderId) || !refundedAt ||
      !Number.isInteger(input.amount) || input.amount < 1 || input.amount > 2_147_483_647 ||
      !/^[\p{L}\p{N}./:_ -]{3,80}$/u.test(reference)) return "invalid";
  return db.$transaction<Result>(async tx => {
    if (!await isOwner(tx, actorId)) return "permission";
    await lockOrder(tx, input.orderId);
    await tx.$queryRaw`SELECT "orderId" FROM "CashOnDeliveryRecord" WHERE "orderId" = ${input.orderId}::uuid FOR UPDATE`;
    const entry = await tx.returnCase.findFirst({
      where: { id: input.caseId, orderId: input.orderId, inspectedAt: { not: null } },
      select: { inspectedAt: true, order: { select: { cashOnDelivery: { select: { collectedKopecks: true } } } } },
    });
    const collected = entry?.order.cashOnDelivery?.collectedKopecks;
    if (!entry?.inspectedAt || !collected) return "state";
    if (input.day < businessDay(entry.inspectedAt)) return "invalid";
    const previous = await tx.manualRefund.findFirst({
      where: { reference, returnCase: { orderId: input.orderId } },
    });
    if (previous) return previous.caseId === input.caseId && previous.amount === input.amount &&
      previous.refundedAt.getTime() === refundedAt.getTime() ? "saved" : "conflict";

    const sum = await tx.manualRefund.aggregate({ where: { returnCase: { orderId: input.orderId } }, _sum: { amount: true } });
    if ((sum._sum.amount ?? 0) + input.amount > collected) return "quantity";
    const refund = await tx.manualRefund.create({ data: { caseId: input.caseId, reference, amount: input.amount, refundedAt } });
    await tx.adminAudit.create({
      data: { userId: actorId, action: "return.refund", targetId: input.orderId, changes: { refundId: refund.id, amount: input.amount } },
    });
    return "saved";
  });
}
