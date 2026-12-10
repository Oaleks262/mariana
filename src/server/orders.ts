import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { normalizedUkrainianPhone } from "../domain/phone.ts";
import { promoCode, promotionDiscount } from "../domain/promotions.ts";
import { activeOwnerTermsVersion, lockStoreLaunch } from "./store-launch.ts";

type OrderInput = {
  idempotencyKey: string;
  firstName: string;
  lastName: string;
  phone: string;
  acceptedTermsVersion: string;
  locationId: string;
  expectedLocationLabel?: string;
  lines: { variantId: string; quantity: number; expectedPriceKopecks?: number }[];
  guest?: { phoneKey: string; reservationHours: number };
  promotion?: { code: string; expectedDiscount: number };
  managedTerms?: boolean;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reservationTimeMs = 30 * 60 * 1000;

export class OrderError extends Error {}

export function normalizePhone(value: string) {
  const normalized = normalizedUkrainianPhone(value);
  if (!normalized) throw new OrderError("Вкажіть коректний український номер телефону.");
  return normalized;
}

// The guest adapter authenticates the checkout snapshot and checks legal acceptance.
export async function createOrder(db: PrismaClient, input: OrderInput, currentTermsVersion: string) {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if ([firstName, lastName].some(name => !name || name.length > 100)) {
    throw new OrderError("Вкажіть ім’я та прізвище отримувача.");
  }
  if (!uuid.test(input.idempotencyKey) || !uuid.test(input.locationId)) {
    throw new OrderError("Недійсні дані оформлення.");
  }
  const phone = normalizePhone(input.phone);
  if (!currentTermsVersion || input.acceptedTermsVersion !== currentTermsVersion) {
    throw new OrderError("Підтвердьте актуальні умови замовлення.");
  }
  const uniqueVariants = new Set(input.lines.map(line => line.variantId.toLowerCase()));
  if (!input.lines.length || input.lines.length > 50 || uniqueVariants.size !== input.lines.length ||
      input.lines.some(line => !uuid.test(line.variantId) || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20)) {
    throw new OrderError("Перевірте склад і кількість товарів у кошику.");
  }
  const lines = input.lines.map(line => ({
    variantId: line.variantId.toLowerCase(), quantity: line.quantity, expectedPriceKopecks: line.expectedPriceKopecks,
  }))
    .sort((a, b) => a.variantId.localeCompare(b.variantId));
  const idempotencyKey = input.idempotencyKey.toLowerCase();
  const locationId = input.locationId.toLowerCase();
  const requestFingerprint = createHash("sha256")
    .update(JSON.stringify([firstName, lastName, phone, currentTermsVersion, locationId, input.expectedLocationLabel, lines, input.promotion]))
    .digest("hex");

  return db.$transaction(async tx => {
    if (input.managedTerms) {
      await lockStoreLaunch(tx, true);
      if (await activeOwnerTermsVersion(tx) !== currentTermsVersion) {
        throw new OrderError("Оформлення призупинене або умови змінилися. Оновіть сторінку.");
      }
    }
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${idempotencyKey}, 0))`;
    const previous = await tx.order.findUnique({ where: { idempotencyKey }, select: { id: true, requestFingerprint: true } });
    if (previous) {
      if (previous.requestFingerprint !== requestFingerprint) throw new OrderError("Цей запит уже використано для іншого замовлення.");
      return { id: previous.id };
    }
    await tx.$queryRaw`SELECT id FROM "ShippingLocation" WHERE id = ${locationId}::uuid FOR SHARE`;
    const now = new Date();
    const location = await tx.shippingLocation.findFirst({
      where: { id: locationId, enabled: true, cashOnDelivery: true, verifiedById: { not: null }, verifiedUntil: { gt: now } },
    });
    if (!location) throw new OrderError("Цей пункт доставки з післяплатою недоступний.");
    const deliveryAddress = `${location.settlement}, ${location.address}`;
    if (input.expectedLocationLabel && input.expectedLocationLabel !== deliveryAddress) {
      throw new OrderError("Адреса відділення змінилася. Виберіть пункт доставки знову.");
    }

    if (input.guest) {
      const windowMs = 15 * 60_000;
      const window = Math.floor(now.getTime() / windowMs);
      const expires = new Date((window + 1) * windowMs);
      const consume = (key: string, limit: number) => tx.$queryRaw<{ attempts: number }[]>`
        INSERT INTO "CheckoutRateBucket" ("key", "attempts", "expiresAt") VALUES (${key}, 1, ${expires})
        ON CONFLICT ("key") DO UPDATE SET "attempts" = "CheckoutRateBucket"."attempts" + 1
        WHERE "CheckoutRateBucket"."attempts" < ${limit} RETURNING "attempts"
      `;
      if (!(await consume(`all:${window}`, 120)).length ||
          !(await consume(`phone:${window}:${input.guest.phoneKey}`, 3)).length) {
        throw new OrderError("Забагато замовлень за короткий час. Спробуйте пізніше.");
      }
    }

    const items = [];
    let expectedKopecks = 0;
    for (const line of lines) {
      const reserved = await tx.productVariant.updateMany({
        where: {
          id: line.variantId,
          active: true,
          priceKopecks: line.expectedPriceKopecks,
          availableQuantity: { gte: line.quantity },
          product: { status: "PUBLISHED", ...(input.guest ? { NOT: { slug: { startsWith: "demo-vovkun-" } } } : {}) },
        },
        data: { availableQuantity: { decrement: line.quantity } },
      });
      if (!reserved.count) throw new OrderError("Ціна або залишок змінилися. Оновіть кошик і перевірте підсумок.");
      const variant = await tx.productVariant.findUniqueOrThrow({
        where: { id: line.variantId }, include: { product: { select: { name: true } } },
      });
      expectedKopecks += variant.priceKopecks * line.quantity;
      items.push({
        variantId: variant.id, quantity: line.quantity, sku: variant.sku,
        variantName: variant.name, productName: variant.product.name,
        unitPriceKopecks: variant.priceKopecks, unitCostKopecks: variant.costKopecks,
        packagingKopecks: variant.packagingKopecks,
        packedLengthMm: variant.packedLengthMm, packedWidthMm: variant.packedWidthMm,
        packedHeightMm: variant.packedHeightMm, packedWeightGrams: variant.packedWeightGrams,
      });
    }
    if (expectedKopecks < 1 || expectedKopecks > 2_147_483_647) throw new OrderError("Сума замовлення виходить за допустимі межі.");
    let discountKopecks = 0;
    let code: string | null = null;
    if (input.promotion) {
      code = promoCode(input.promotion.code);
      if (!code) throw new OrderError("Перевірте промокод.");
      await tx.$queryRaw`SELECT code FROM "PromoCode" WHERE code = ${code} FOR UPDATE`;
      const promotion = await tx.promoCode.findUnique({ where: { code } });
      const amount = promotion && promotionDiscount(promotion, expectedKopecks);
      if (!amount || amount !== input.promotion.expectedDiscount) throw new OrderError("Умови промокоду змінилися. Оновіть підсумок.");
      discountKopecks = amount;
      await tx.promoCode.update({ where: { code }, data: { used: { increment: 1 } } });
    }
    return tx.order.create({
      data: {
        idempotencyKey, requestFingerprint, firstName, lastName, phone, termsVersion: currentTermsVersion,
        acceptedAt: now, reservationExpiresAt: new Date(now.getTime() + (input.guest ? input.guest.reservationHours * 3_600_000 : reservationTimeMs)),
        carrier: location.carrier, locationReference: location.providerReference,
        deliveryAddress, promoCode: code, discountKopecks,
        items: { create: items }, cashOnDelivery: { create: { expectedKopecks: expectedKopecks - discountKopecks } },
      },
      select: { id: true },
    });
  });
}

// Authorization is the caller's responsibility. No public route exposes this command.
export async function confirmOrder(db: Pick<Prisma.TransactionClient, "order">, id: string, now = new Date()) {
  const confirmed = await db.order.updateMany({
    where: { id, status: "NEW", reservationExpiresAt: { gt: now } },
    data: { status: "CONFIRMED" },
  });
  return confirmed.count === 1;
}

// Safe to retry. A confirmed order is outside the reservation expiry workflow.
export async function releaseExpiredOrder(db: PrismaClient, id: string, now = new Date()) {
  return db.$transaction(async tx => {
    const cancelled = await tx.order.updateMany({
      where: { id, status: "NEW", reservationExpiresAt: { lte: now } },
      data: { status: "CANCELLED" },
    });
    if (!cancelled.count) return false;
    await returnReservedInventory(tx, id);
    return true;
  });
}

export async function returnReservedInventory(tx: Prisma.TransactionClient, orderId: string) {
  const items = await tx.orderItem.findMany({ where: { orderId }, orderBy: { variantId: "asc" } });
  for (const item of items) {
    await tx.productVariant.update({
      where: { id: item.variantId },
      data: { availableQuantity: { increment: item.quantity } },
    });
  }
}

export async function releaseExpiredBatch(db: PrismaClient, now = new Date()) {
  const candidates = await db.order.findMany({
    where: { status: "NEW", reservationExpiresAt: { lte: now } },
    orderBy: [{ reservationExpiresAt: "asc" }, { id: "asc" }],
    take: 100,
    select: { id: true },
  });
  let released = 0;
  for (const { id } of candidates) {
    if (await releaseExpiredOrder(db, id, now)) released++;
  }
  return { scanned: candidates.length, released };
}
