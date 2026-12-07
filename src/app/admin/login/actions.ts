"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminSessionSeconds, revokeAdminToken, signInAdmin } from "../../../server/admin-auth";
import { getDatabase } from "../../../server/db";
import { adminCookie } from "../session";

export async function login(form: FormData) {
  const email = form.get("email");
  const password = form.get("password");
  const db = getDatabase();
  if (!db || typeof email !== "string" || typeof password !== "string") redirect("/admin/login?error=1");
  const token = await signInAdmin(db, email, password);
  if (!token) redirect("/admin/login?error=1");
  const jar = await cookies();
  const previous = jar.get(adminCookie)?.value;
  if (previous) await revokeAdminToken(db, previous);
  jar.set(adminCookie, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: adminSessionSeconds,
  });
  redirect("/admin");
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(adminCookie)?.value;
  const db = getDatabase();
  if (db && token) await revokeAdminToken(db, token);
  jar.set(adminCookie, "", {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0,
  });
  redirect("/admin/login");
}
