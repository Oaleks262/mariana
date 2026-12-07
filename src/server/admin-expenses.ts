import type { PrismaClient } from "@prisma/client";
import { locationIdValid } from "../domain/branch-list.ts";
import { parseBusinessDay } from "../domain/cod-ledger.ts";

export const expenseCategories = {
  materials: "Матеріали", packaging: "Пакування", ads: "Реклама",
  operations: "Операційні витрати", other: "Інше",
} as const;

type Result = "saved" | "invalid" | "permission" | "conflict";

export async function saveExpense(db: PrismaClient, actorId: string, input: {
  id: string; category: string; amount: number; note: string; day: string;
}): Promise<Result> {
  const note = input.note.trim();
  const paidAt = parseBusinessDay(input.day);
  if (!locationIdValid(input.id) || !Object.hasOwn(expenseCategories, input.category) || !paidAt ||
      !Number.isInteger(input.amount) || input.amount < 1 || input.amount > 2_147_483_647 ||
      !/^[^\p{Cc}]{3,300}$/u.test(note)) return "invalid";
  return db.$transaction<Result>(async tx => {
    if (!await tx.adminUser.findFirst({ where: { id: actorId, role: "OWNER", enabled: true }, select: { id: true } })) return "permission";
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.id}, 17))`;
    const existing = await tx.operatingExpense.findUnique({ where: { id: input.id } });
    if (existing) return !existing.voidedAt && existing.category === input.category && existing.amount === input.amount &&
      existing.note === note && existing.paidAt.getTime() === paidAt.getTime() ? "saved" : "conflict";
    await tx.operatingExpense.create({ data: { id: input.id, category: input.category, amount: input.amount, note, paidAt } });
    await tx.adminAudit.create({
      data: { userId: actorId, action: "expense.create", targetId: input.id, changes: { category: input.category, amount: input.amount } },
    });
    return "saved";
  });
}

export async function voidExpense(db: PrismaClient, actorId: string, id: string, reason: string): Promise<Result> {
  if (!locationIdValid(id) || !/^[^\p{Cc}]{3,300}$/u.test(reason.trim())) return "invalid";
  return db.$transaction<Result>(async tx => {
    if (!await tx.adminUser.findFirst({ where: { id: actorId, role: "OWNER", enabled: true }, select: { id: true } })) return "permission";
    const updated = await tx.operatingExpense.updateMany({ where: { id, voidedAt: null }, data: { voidedAt: new Date() } });
    if (!updated.count) return "conflict";
    await tx.adminAudit.create({ data: { userId: actorId, action: "expense.void", targetId: id, changes: { reason: reason.trim() } } });
    return "saved";
  });
}
