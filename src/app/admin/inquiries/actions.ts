"use server";

import { redirect } from "next/navigation";
import { locationIdValid } from "../../../domain/branch-list";
import { requireAdmin } from "../session";

export async function closeInquiry(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const id = form.get("id");
  if (!locationIdValid(id)) redirect("/admin/inquiries");
  await db.$transaction(async tx => {
    const updated = await tx.storeInquiry.updateMany({ where: { id, closedAt: null }, data: { closedAt: new Date() } });
    if (updated.count) await tx.adminAudit.create({
      data: { userId: admin.id, action: "inquiry.close", targetId: id, changes: {} },
    });
  });
  redirect("/admin/inquiries?saved=1");
}
