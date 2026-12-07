"use server";

import { redirect } from "next/navigation";
import { addAdminUser, setAdminEnabled } from "../../../server/admin-users";
import { requireAdmin } from "../session";

export async function addUser(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const email = form.get("email");
  const password = form.get("password");
  const role = form.get("role");
  if (typeof email !== "string" || typeof password !== "string" || (role !== "OWNER" && role !== "CONTENT")) {
    redirect("/admin/users?issue=invalid");
  }
  const result = await addAdminUser(db, admin.id, { email, password, role });
  redirect(result === "saved" ? "/admin/users?saved=1" : `/admin/users?issue=${result}`);
}

export async function toggleUser(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const id = form.get("id");
  const enabled = form.get("enabled");
  if (typeof id !== "string" || (enabled !== "1" && enabled !== "0")) redirect("/admin/users?issue=invalid");
  const result = await setAdminEnabled(db, admin.id, id, enabled === "1");
  redirect(result === "saved" ? "/admin/users?saved=1" : `/admin/users?issue=${result}`);
}
