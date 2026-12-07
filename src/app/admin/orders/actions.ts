"use server";

import { redirect } from "next/navigation";
import { confirmOrder } from "../../../server/orders";
import { dispatchOrder } from "../../../server/manual-shipment";
import { requireAdmin } from "../session";

export async function confirmFromAdmin(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const id = form.get("id");
  if (typeof id !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
    redirect("/admin/orders?issue=1");
  }
  const confirmed = await db.$transaction(async tx => {
    if (!await confirmOrder(tx, id)) return false;
    await tx.adminAudit.create({
      data: { userId: admin.id, action: "order.confirm", targetId: id, changes: { status: "CONFIRMED" } },
    });
    return true;
  });
  redirect(confirmed ? "/admin/orders?saved=1" : "/admin/orders?issue=1");
}

export async function dispatchFromAdmin(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const id = form.get("id");
  const tracking = form.get("tracking");
  if (typeof id !== "string" || typeof tracking !== "string" || tracking.length > 64) redirect("/admin/orders?issue=tracking");
  const result = await dispatchOrder(db, admin.id, id, tracking);
  const issues = { invalid: "tracking", permission: "permission", state: "state", duplicate: "duplicate" };
  redirect(result === "saved" ? "/admin/orders?saved=shipment" : `/admin/orders?issue=${issues[result]}`);
}
