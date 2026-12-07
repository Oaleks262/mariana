"use server";

import { redirect } from "next/navigation";
import type { ProductionStatus } from "@prisma/client";
import { addProductionTask, advanceProduction, productionLabels } from "../../../server/production";
import { requireAdmin } from "../session";

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
};
const quantity = (value: string) => /^\d{1,5}$/.test(value) ? Number(value) : NaN;
const statusValid = (value: string): value is ProductionStatus => Object.hasOwn(productionLabels, value);
const resultLink = (result: string) => result === "saved" ? "/admin/production?saved=1" : `/admin/production?issue=${result}`;

export async function createTask(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const due = field(form, "due");
  const sku = field(form, "sku");
  if (sku.length < 1 || sku.length > 64) redirect(resultLink("invalid"));
  const date = due ? new Date(`${due}T00:00:00Z`) : null;
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== due || due < "2000-01-01" || due > "2100-12-31")) redirect(resultLink("invalid"));
  const variant = await db.productVariant.findUnique({ where: { sku }, select: { id: true } });
  if (!variant) redirect(resultLink("invalid"));
  const result = await addProductionTask(db, admin.id, {
    id: field(form, "id"), variantId: variant.id, quantity: quantity(field(form, "quantity")), notes: field(form, "notes"), dueDate: date,
  });
  redirect(resultLink(result));
}

export async function advanceTask(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const previous = field(form, "previous");
  const next = field(form, "next");
  if (!statusValid(previous) || !statusValid(next)) redirect(resultLink("invalid"));
  const result = await advanceProduction(db, admin.id, {
    id: field(form, "id"), previous, next, accepted: next === "READY" ? quantity(field(form, "accepted")) : null,
  });
  redirect(resultLink(result));
}
