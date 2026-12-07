"use server";

import { redirect } from "next/navigation";
import { disableVerifiedBranch, isCarrier, saveVerifiedBranch, saveVerifiedBranches } from "../../../server/delivery-directory";
import { parseBranchList } from "../../../domain/branch-list";
import { requireAdmin } from "../session";

const read = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
};

export async function verifyBranch(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const carrier = form.get("carrier");
  if (!isCarrier(carrier) || form.get("confirmed") !== "on") redirect("/admin/delivery?issue=1");
  const result = await saveVerifiedBranch(db, admin.id, {
    carrier,
    providerReference: read(form, "reference"),
    settlement: read(form, "settlement"),
    branchNumber: read(form, "branchNumber"),
    address: read(form, "address"),
    evidence: read(form, "evidence"),
    verificationDays: Number(read(form, "verificationDays") || "1"),
  });
  redirect(result ? "/admin/delivery?saved=1" : "/admin/delivery?issue=1");
}

export async function importBranches(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const carrier = form.get("carrier");
  const list = form.get("list");
  if (!isCarrier(carrier) || typeof list !== "string" || form.get("confirmed") !== "on") {
    redirect("/admin/delivery?issue=1");
  }
  const parsed = parseBranchList(carrier, list);
  if ("error" in parsed) redirect(`/admin/delivery?issue=${parsed.error}&line=${parsed.line}`);
  const saved = await saveVerifiedBranches(db, admin.id, {
    carrier, branches: parsed.rows, evidence: read(form, "evidence"),
    verificationDays: Number(read(form, "verificationDays") || "1"),
  });
  redirect(saved ? `/admin/delivery?imported=${saved.length}` : "/admin/delivery?issue=1");
}

export async function disableBranch(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const updated = await disableVerifiedBranch(db, admin.id, read(form, "id"));
  redirect(updated ? "/admin/delivery?saved=1" : "/admin/delivery?issue=1");
}
