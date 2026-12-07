"use server";

import { redirect } from "next/navigation";
import { parseHryvnias } from "../../../domain/cod-ledger";
import { saveExpense, voidExpense } from "../../../server/admin-expenses";
import { requireAdmin } from "../session";

const field = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};
const resultLink = (result: string) => result === "saved" ? "/admin/expenses?saved=1" : `/admin/expenses?issue=${result}`;

export async function recordExpense(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const amount = parseHryvnias(field(form, "amount"));
  if (!amount) redirect(resultLink("invalid"));
  const result = await saveExpense(db, admin.id, {
    id: field(form, "id"), amount, category: field(form, "category"), day: field(form, "day"), note: field(form, "note"),
  });
  redirect(resultLink(result));
}

export async function annulExpense(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const result = await voidExpense(db, admin.id, field(form, "id"), field(form, "reason"));
  redirect(resultLink(result));
}
