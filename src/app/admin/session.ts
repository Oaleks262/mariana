import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { adminForToken } from "../../server/admin-auth";
import { getDatabase } from "../../server/db";

export const adminCookie = process.env.NODE_ENV === "production" ? "__Host-vovkun_admin" : "vovkun_admin";

export const currentAdmin = cache(async () => {
  const db = getDatabase();
  if (!db) return null;
  const token = (await cookies()).get(adminCookie)?.value;
  const admin = await adminForToken(db, token);
  return admin ? { db, admin } : null;
});

export async function requireAdmin(ownerOnly = false) {
  const session = await currentAdmin();
  if (!session) redirect("/admin/login");
  if (ownerOnly && session.admin.role !== "OWNER") redirect("/admin?issue=permission");
  return session;
}
