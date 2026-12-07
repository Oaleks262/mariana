"use server";

import { redirect } from "next/navigation";
import { locationIdValid } from "../../../../../domain/branch-list";
import { parseHryvnias } from "../../../../../domain/cod-ledger";
import { recordCollection, recordPayout } from "../../../../../server/cod-ledger";
import { requireAdmin } from "../../../session";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export async function saveCollection(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const orderId = form.get("orderId");
  if (!locationIdValid(orderId)) redirect("/admin/orders");
  const amount = parseHryvnias(text(form, "amount"));
  const base = `/admin/orders/${orderId}/cod`;
  if (!amount) redirect(`${base}?issue=invalid`);
  const result = await recordCollection(db, admin.id, { orderId, amount, day: text(form, "day") });
  redirect(result === "saved" ? `${base}?saved=1` : `${base}?issue=${result}`);
}

export async function saveSettlement(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const orderId = form.get("orderId");
  if (!locationIdValid(orderId)) redirect("/admin/orders");
  const amount = parseHryvnias(text(form, "amount"));
  const deductions = parseHryvnias(text(form, "deductions").trim() || "0");
  const base = `/admin/orders/${orderId}/cod`;
  if (!amount || deductions === null) redirect(`${base}?issue=invalid`);
  const result = await recordPayout(db, admin.id, {
    orderId, amount, deductions, day: text(form, "day"),
    reference: text(form, "reference"), deductionNote: text(form, "deductionNote"),
  });
  redirect(result === "saved" ? `${base}?saved=1` : `${base}?issue=${result}`);
}
