import type { PrismaClient, ProductionStatus } from "@prisma/client";
import { locationIdValid } from "../domain/branch-list.ts";

export const productionLabels = {
  QUEUED: "У черзі", IN_PROGRESS: "У виробництві", CURING: "Сушіння", INSPECTION: "Контроль якості", READY: "Готово", CANCELLED: "Скасовано",
} as const;

export const productionNext: Record<ProductionStatus, readonly ProductionStatus[]> = {
  QUEUED: ["IN_PROGRESS", "CANCELLED"], IN_PROGRESS: ["CURING", "INSPECTION", "CANCELLED"],
  CURING: ["INSPECTION", "CANCELLED"], INSPECTION: ["READY", "CANCELLED"], READY: [], CANCELLED: [],
};

type Result = "saved" | "invalid" | "permission" | "state" | "conflict";

export async function addProductionTask(db: PrismaClient, actorId: string, input: {
  id: string; variantId: string; quantity: number; notes: string; dueDate: Date | null;
}): Promise<Result> {
  const { id, variantId, quantity, dueDate } = input;
  const notes = input.notes.trim();
  if (!locationIdValid(id) || !locationIdValid(variantId) || !Number.isInteger(quantity) ||
      quantity < 1 || quantity > 10_000 || notes.length > 500 || (dueDate && Number.isNaN(dueDate.getTime()))) return "invalid";
  return db.$transaction<Result>(async tx => {
    if (!await tx.adminUser.findFirst({ where: { id: actorId, enabled: true, role: "OWNER" }, select: { id: true } })) return "permission";
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 13))`;
    const previous = await tx.productionTask.findUnique({ where: { id } });
    if (previous) return previous.variantId === variantId && previous.quantity === quantity && previous.notes === notes &&
      previous.dueDate?.getTime() === dueDate?.getTime() ? "saved" : "conflict";
    if (!await tx.productVariant.findFirst({ where: { id: variantId, active: true, product: { status: { not: "ARCHIVED" } } }, select: { id: true } })) return "invalid";
    await tx.productionTask.create({ data: { id, variantId, quantity, dueDate, notes } });
    await tx.adminAudit.create({ data: { userId: actorId, action: "production.create", targetId: id, changes: { variantId, quantity } } });
    return "saved";
  });
}

export async function advanceProduction(db: PrismaClient, actorId: string, input: {
  id: string; previous: ProductionStatus; next: ProductionStatus; accepted: number | null;
}): Promise<Result> {
  const { id, previous, next, accepted } = input;
  if (!locationIdValid(id) || !Object.hasOwn(productionNext, previous) || !productionNext[previous].includes(next) ||
      (next === "READY" ? accepted === null || !Number.isInteger(accepted) || accepted < 0 : accepted !== null)) return "invalid";
  return db.$transaction<Result>(async tx => {
    if (!await tx.adminUser.findFirst({ where: { id: actorId, enabled: true, role: "OWNER" }, select: { id: true } })) return "permission";
    await tx.$queryRaw`SELECT id FROM "ProductionTask" WHERE id = ${id}::uuid FOR UPDATE`;
    const task = await tx.productionTask.findUnique({ where: { id } });
    if (!task) return "invalid";
    if (task.status === next) return task.accepted === accepted ? "saved" : "conflict";
    if (task.status !== previous) return "state";
    if (accepted !== null && accepted > task.quantity) return "invalid";
    if (accepted) await tx.productVariant.update({
      where: { id: task.variantId }, data: { availableQuantity: { increment: accepted } },
    });
    await tx.productionTask.update({ where: { id }, data: { status: next, accepted } });
    await tx.adminAudit.create({ data: { userId: actorId, action: "production.advance", targetId: id, changes: { previous, next, accepted } } });
    return "saved";
  });
}
