"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { checkoutSettings, guestPhoneKey, makeOrderReceipt, makeTrackingAccess, readCheckoutIntent, receiptCookie, receiptSeconds, trackingCookie, trackingSeconds } from "../../server/checkout";
import { getDatabase } from "../../server/db";
import { createOrder, normalizePhone, OrderError } from "../../server/orders";
import { CART_COOKIE, readCart } from "../storefront-cart";

export type CheckoutState = { error?: string };

export async function placeGuestOrder(_: CheckoutState, form: FormData): Promise<CheckoutState> {
  const db = getDatabase();
  const config = await checkoutSettings();
  if (!config || !db) return { error: "Оформлення замовлень зараз недоступне." };
  const token = form.get("intent");
  const intent = typeof token === "string" && readCheckoutIntent(token, config.secret);
  if (!intent || intent.termsVersion !== config.termsVersion) return { error: "Оновіть сторінку й перевірте кошик та умови замовлення." };
  if (form.get("acceptTerms") !== "on" || form.get("website")) return { error: "Перевірте введені дані та підтвердьте умови." };
  const cart = await readCart();
  const matches = Object.keys(cart).length === intent.lines.length && intent.lines.every(line => cart[line.variantId] === line.quantity);
  if (!matches && !await db.order.findUnique({ where: { idempotencyKey: intent.id }, select: { id: true } })) {
    return { error: "Кошик змінився. Поверніться до кошика та перевірте підсумок." };
  }
  const firstName = form.get("firstName");
  const lastName = form.get("lastName");
  const rawPhone = form.get("phone");
  if (typeof firstName !== "string" || typeof lastName !== "string" || typeof rawPhone !== "string" || rawPhone.length > 40) {
    return { error: "Вкажіть контактні дані отримувача." };
  }
  let result: { id: string };
  try {
    const phone = normalizePhone(rawPhone);
    result = await createOrder(db, {
      idempotencyKey: intent.id, firstName, lastName, phone, locationId: intent.locationId,
      expectedLocationLabel: intent.locationLabel, acceptedTermsVersion: intent.termsVersion, lines: intent.lines,
      promotion: intent.promotion,
      guest: { phoneKey: guestPhoneKey(phone, config.secret), reservationHours: 24 },
      managedTerms: config.managed,
    }, config.termsVersion);
  } catch (error) {
    return { error: error instanceof OrderError ? error.message : "Не вдалося отримати підтвердження. Повторіть надсилання цієї форми." };
  }
  const jar = await cookies();
  if (matches) jar.delete(CART_COOKIE);
  jar.set(receiptCookie, makeOrderReceipt(result.id, config.secret), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
    path: "/order/success", maxAge: receiptSeconds,
  });
  jar.set(trackingCookie, makeTrackingAccess(result.id, config.secret), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
    path: "/order/tracking", maxAge: trackingSeconds,
  });
  redirect("/order/success");
}
