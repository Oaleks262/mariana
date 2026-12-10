"use server";

import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { isCarrier } from "../../domain/branch-list";
import { normalizedUkrainianPhone } from "../../domain/phone";
import { guestPhoneKey, readCheckoutIntent } from "../../server/checkout";
import { getDatabase } from "../../server/db";
import { telegramPreviewConfig } from "../../server/telegram-order-config";
import { previewOrderLimit, previewOrderTerms } from "../../server/telegram-order-preview";
import { readCart } from "../storefront-cart";

export async function placePreviewOrder(input: { token: string; name: string; phone: string; carrier: string; city: string; branch: string }) {
  const config = telegramPreviewConfig();
  const db = getDatabase();
  if (!config || !db || !input || typeof input.token !== "string" || input.token.length > 10_000) {
    return { error: "Збереження тестових замовлень зараз недоступне." };
  }
  const intent = readCheckoutIntent(input.token, config.secret);
  if (!intent || intent.termsVersion !== previewOrderTerms) return { error: "Оновіть сторінку, щоб оформити тестове замовлення." };
  const { carrier, branch } = input;
  const phone = typeof input.phone === "string" && input.phone.length <= 40 && normalizedUkrainianPhone(input.phone);
  const name = typeof input.name === "string" && input.name.trim();
  const city = typeof input.city === "string" && input.city.trim();
  if (!phone || !name || !city || !/^[^\p{Cc}]{2,200}$/u.test(name) || !/^[^\p{Cc}]{2,80}$/u.test(city) ||
      !isCarrier(carrier) || !["1", "2", "10"].includes(branch)) return { error: "Перевірте контактні дані та тестове відділення." };
  const cart = await readCart();
  if (!intent.lines.length || intent.lines.length !== Object.keys(cart).length ||
      !intent.lines.every(line => cart[line.variantId] === line.quantity)) return { error: "Кошик змінився. Оновіть сторінку." };
  const fingerprint = createHash("sha256").update(JSON.stringify([name, phone, carrier, city, branch])).digest("hex");
  const fingerprintError = { error: "Для нового тестового замовлення оновіть сторінку." };

  try {
    return await db.$transaction(async tx => {
      const expiresAt = config.until;
      const phoneKey = `telegram-preview:${+expiresAt}:${guestPhoneKey(phone, config.secret)}`;
      const admission = await tx.$queryRaw<{ attempts: number }[]>`
        INSERT INTO "CheckoutRateBucket" ("key","attempts","expiresAt") VALUES (${phoneKey},1,${expiresAt})
        ON CONFLICT ("key") DO UPDATE SET "attempts" = "CheckoutRateBucket"."attempts" + 1
        RETURNING "attempts"
      `;
      if (!admission.length) throw new Error("Preview rate lock unavailable");
      const previous = await tx.order.findUnique({ where: { idempotencyKey: intent.id },
        select: { id: true, requestFingerprint: true, termsVersion: true } });
      if (previous) return previous.termsVersion === previewOrderTerms && previous.requestFingerprint === fingerprint
        ? { reference: previous.id.slice(-8).toUpperCase() } : fingerprintError;
      const count = await tx.order.count({ where: { phone, termsVersion: previewOrderTerms, reservationExpiresAt: { gt: new Date() } } });
      if (count >= previewOrderLimit) return { error: "Ліміт тестових замовлень для цього номера вичерпано." };
      const bucket = Math.floor(Date.now() / 60_000);
      const bucketExpiry = new Date((bucket + 1) * 60_000);
      const allowed = await tx.$queryRaw<{ attempts: number }[]>`
        INSERT INTO "CheckoutRateBucket" ("key","attempts","expiresAt") VALUES (${`telegram-preview-global:${bucket}`},1,${bucketExpiry})
        ON CONFLICT ("key") DO UPDATE SET "attempts" = "CheckoutRateBucket"."attempts" + 1
        WHERE "CheckoutRateBucket"."attempts" < 20 RETURNING "attempts"
      `;
      if (!allowed.length) return { error: "Забагато тестів одночасно. Спробуйте через хвилину." };
      const variants = await tx.productVariant.findMany({
        where: { id: { in: intent.lines.map(line => line.variantId) }, active: true,
          product: { status: "PUBLISHED", slug: { startsWith: "demo-vovkun-" } } },
        include: { product: { select: { name: true } } },
      });
      const items = intent.lines.flatMap(line => {
        const variant = variants.find(item => item.id === line.variantId);
        if (!variant || variant.priceKopecks !== line.expectedPriceKopecks || line.quantity > variant.availableQuantity) return [];
        return [{ variantId: variant.id, productName: variant.product.name, variantName: variant.name, sku: variant.sku,
          quantity: line.quantity, unitPriceKopecks: variant.priceKopecks }];
      });
      if (items.length !== intent.lines.length) return { error: "Кошик змінився. Оновіть сторінку." };
      const [firstName, ...lastName] = name.split(/\s+/);
      const order = await tx.order.create({ data: {
        firstName, lastName: lastName.join(" "), phone, carrier,
        idempotencyKey: intent.id, requestFingerprint: fingerprint, termsVersion: previewOrderTerms,
        acceptedAt: new Date(), reservationExpiresAt: expiresAt, locationReference: `telegram-preview-${branch}`,
        deliveryAddress: `${city}, демо-відділення №${branch}`, items: { create: items },
      }, select: { id: true } });
      return { reference: order.id.slice(-8).toUpperCase() };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return fingerprintError;
    return { error: "Не вдалося зберегти тестове замовлення. Спробуйте ще раз." };
  }
}
