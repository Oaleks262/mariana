"use server";

import { redirect } from "next/navigation";
import { locationIdValid } from "../../../../../domain/branch-list";
import { cancelBeforeDispatch, inspectReturn, openReturn, recordManualRefund } from "../../../../../server/returns";
import { parseHryvnias } from "../../../../../domain/cod-ledger";
import { requireAdmin } from "../../../session";

function quantities(form: FormData) {
  const result: Record<string, number> = {};
  for (const [key, value] of form) {
    if (!key.startsWith("item:")) continue;
    const id = key.slice(5).toLowerCase();
    if (!locationIdValid(id) || Object.hasOwn(result, id) || Object.keys(result).length >= 50 ||
        typeof value !== "string" || !/^\d{1,2}$/.test(value)) return null;
    result[id] = Number(value);
  }
  return result;
}

export async function cancelFromPanel(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const id = form.get("orderId");
  const reason = form.get("reason");
  if (!locationIdValid(id)) redirect("/admin/orders");
  const base = `/admin/orders/${id}/returns`;
  const result = typeof reason === "string" ? await cancelBeforeDispatch(db, admin.id, id, reason) : "invalid";
  redirect(result === "saved" ? `${base}?saved=cancel` : `${base}?issue=${result}`);
}

export async function registerReturn(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const orderId = form.get("orderId");
  const id = form.get("returnId");
  const reason = form.get("reason");
  if (!locationIdValid(orderId)) redirect("/admin/orders");
  const base = `/admin/orders/${orderId}/returns`;
  const input = quantities(form);
  if (!locationIdValid(id) || typeof reason !== "string" || !input) redirect(`${base}?issue=invalid`);
  const lines = Object.entries(input).filter(([, quantity]) => quantity > 0).map(([itemId, quantity]) => ({ itemId, quantity }));
  const result = await openReturn(db, admin.id, { id, orderId, reason, lines });
  redirect(result === "saved" ? `${base}?saved=return` : `${base}?issue=${result}`);
}

export async function recordInspection(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const orderId = form.get("orderId");
  const id = form.get("returnId");
  if (!locationIdValid(orderId)) redirect("/admin/orders");
  const base = `/admin/orders/${orderId}/returns`;
  const resalable = quantities(form);
  if (!locationIdValid(id) || !resalable || form.get("received") !== "on") redirect(`${base}?issue=invalid`);
  const result = await inspectReturn(db, admin.id, { orderId, id, resalable });
  redirect(result === "saved" ? `${base}?saved=inspection` : `${base}?issue=${result}`);
}

export async function saveManualRefund(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const orderId = form.get("orderId");
  if (!locationIdValid(orderId)) redirect("/admin/orders");
  const base = `/admin/orders/${orderId}/returns`;
  const caseId = form.get("returnId");
  const rawAmount = form.get("amount");
  const reference = form.get("reference");
  const day = form.get("day");
  const amount = typeof rawAmount === "string" ? parseHryvnias(rawAmount) : null;
  if (!locationIdValid(caseId) || !amount || typeof reference !== "string" || typeof day !== "string") redirect(`${base}?issue=invalid`);
  const result = await recordManualRefund(db, admin.id, { caseId, orderId, amount, reference, day });
  redirect(result === "saved" ? `${base}?saved=refund` : `${base}?issue=${result === "quantity" ? "refund-limit" : result}`);
}
