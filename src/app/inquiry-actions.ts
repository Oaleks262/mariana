"use server";

import { redirect } from "next/navigation";
import { getDatabase } from "../server/db";
import { checkoutSettings, guestPhoneKey } from "../server/checkout";
import { normalizePhone } from "../server/orders";
import { locationIdValid } from "../domain/branch-list";

const read = (data: FormData, key: string) => {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
};

export async function submitInquiry(form: FormData) {
  const db = getDatabase();
  const config = await checkoutSettings();
  const kind = form.get("kind");
  const path = kind === "WHOLESALE" ? "/wholesale" : "/custom-order";
  if (!db || !config || (kind !== "WHOLESALE" && kind !== "CUSTOM") || form.get("consent") !== "on" || read(form, "website")) redirect(`${path}?issue=1`);
  const id = form.get("id");
  const name = read(form, "name");
  const rawPhone = read(form, "phone");
  const details = read(form, "details");
  if (!locationIdValid(id) || name.length < 2 || name.length > 120 || rawPhone.length > 40 || details.length < 8 || details.length > 2000) redirect(`${path}?issue=1`);
  let phone: string;
  try { phone = normalizePhone(rawPhone); } catch { redirect(`${path}?issue=1`); }
  const saved = await db.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${id}, 19))`;
    const existing = await tx.storeInquiry.findUnique({ where: { id }, select: { phone: true, kind: true, name: true, details: true } });
    if (existing) return existing.phone === phone && existing.kind === kind && existing.name === name && existing.details === details;
    const day = Math.floor(Date.now() / 86_400_000);
    const expires = new Date((day + 1) * 86_400_000);
    for (const [key, limit] of [[`inquiry:all:${day}`, 200], [`inquiry:${day}:${guestPhoneKey(phone, config.secret)}`, 4]] as const) {
      const changed = await tx.$queryRaw<{ attempts: number }[]>`
        INSERT INTO "CheckoutRateBucket" ("key", "attempts", "expiresAt") VALUES (${key}, 1, ${expires})
        ON CONFLICT ("key") DO UPDATE SET "attempts" = "CheckoutRateBucket"."attempts" + 1
        WHERE "CheckoutRateBucket"."attempts" < ${limit} RETURNING "attempts"
      `;
      if (!changed.length) return false;
    }
    await tx.storeInquiry.create({ data: { id, kind, name, phone, details, consentVersion: config.termsVersion } });
    return true;
  });
  redirect(saved ? `${path}?saved=1` : `${path}?issue=1`);
}
