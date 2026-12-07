"use server";

import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { promoCode } from "../../../domain/promotions";
import { parseHryvnias } from "../../../domain/cod-ledger";
import { requireAdmin } from "../session";

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};
const int = (value: string, lo: number, hi: number) => {
  const result = /^\d{1,6}$/.test(value) ? Number(value) : NaN;
  return result >= lo && result <= hi ? result : null;
};

export async function createPromotion(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const code = promoCode(text(form, "code"));
  const type = text(form, "type");
  const value = text(form, "value");
  const fixedKopecks = type === "fixed" ? parseHryvnias(value) : null;
  const pct = type === "percent" ? int(value, 1, 99) : null;
  const minimum = parseHryvnias(text(form, "minimum") || "0");
  const usageLimit = int(text(form, "uses"), 1, 100000);
  const days = int(text(form, "days"), 1, 365);
  if (!code || (!fixedKopecks && !pct) || minimum === null || !usageLimit || !days) redirect("/admin/promotions?issue=invalid");
  try {
    await db.$transaction(async tx => {
      await tx.promoCode.create({
        data: { code, fixedKopecks, basisPoints: pct ? pct * 100 : null, minimum, usageLimit,
          endsAt: new Date(Date.now() + days * 86_400_000) },
      });
      await tx.adminAudit.create({ data: { userId: admin.id, action: "promo.create", targetId: code, changes: { usageLimit } } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") redirect("/admin/promotions?issue=duplicate");
    throw error;
  }
  redirect("/admin/promotions?saved=1");
}

export async function stopPromotion(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const code = promoCode(text(form, "code"));
  if (!code) redirect("/admin/promotions?issue=invalid");
  await db.$transaction(async tx => {
    const changed = await tx.promoCode.updateMany({ where: { code, active: true }, data: { active: false } });
    if (changed.count) await tx.adminAudit.create({ data: { userId: admin.id, action: "promo.stop", targetId: code, changes: {} } });
  });
  redirect("/admin/promotions?saved=1");
}
