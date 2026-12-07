import type { PrismaClient } from "@prisma/client";
import { businessDay, parseBusinessDay } from "../domain/cod-ledger.ts";

export function reportPeriod(from?: string, to?: string, now = new Date()) {
  const end = to ?? businessDay(now);
  const endDate = parseBusinessDay(end, now);
  if (!endDate) return null;
  const start = from ?? new Date(endDate.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
  const startDate = parseBusinessDay(start, now);
  if (!startDate || start > end || endDate.getTime() - startDate.getTime() >= 366 * 86_400_000) return null;
  return { from: start, to: end };
}

export async function periodReport(db: PrismaClient, period: { from: string; to: string }) {
  const [result] = await db.$queryRaw<{
    orders: bigint; cancelled: bigint; orderValue: bigint; collected: bigint; paid: bigint; deducted: bigint;
    dispatched: bigint; inspectedReturns: bigint; refunded: bigint; expenses: bigint;
  }[]>`
    WITH bounds AS (
      SELECT (${period.from}::date::timestamp AT TIME ZONE 'Europe/Kyiv') AS lo,
        ((${period.to}::date + 1)::timestamp AT TIME ZONE 'Europe/Kyiv') AS hi
    ),
    orders AS (
      SELECT count(*) AS orders, count(*) FILTER (WHERE o.status = 'CANCELLED') AS cancelled,
        coalesce(sum(c."expectedKopecks") FILTER (WHERE o.status <> 'CANCELLED'), 0) AS "orderValue"
      FROM "Order" o CROSS JOIN bounds b LEFT JOIN "CashOnDeliveryRecord" c ON c."orderId" = o.id
      WHERE o."createdAt" >= b.lo AND o."createdAt" < b.hi
    ),
    collections AS (
      SELECT coalesce(sum(c."collectedKopecks"), 0) AS collected FROM "CashOnDeliveryRecord" c CROSS JOIN bounds b
      WHERE c."collectedAt" >= b.lo AND c."collectedAt" < b.hi
    ),
    payouts AS (
      SELECT coalesce(sum(s."settledKopecks"), 0) AS paid, coalesce(sum(s."deductedKopecks"), 0) AS deducted
      FROM "Settlement" s CROSS JOIN bounds b WHERE s."settledAt" >= b.lo AND s."settledAt" < b.hi
    ),
    shipments AS (
      SELECT count(*) AS dispatched FROM "ManualShipment" s CROSS JOIN bounds b
      WHERE s."dispatchedAt" >= b.lo AND s."dispatchedAt" < b.hi
    ),
    returns AS (
      SELECT count(*) AS "inspectedReturns" FROM "ReturnCase" r CROSS JOIN bounds b
      WHERE r."inspectedAt" >= b.lo AND r."inspectedAt" < b.hi
    ),
    refunds AS (
      SELECT coalesce(sum(r.amount), 0) AS refunded FROM "ManualRefund" r CROSS JOIN bounds b
      WHERE r."refundedAt" >= b.lo AND r."refundedAt" < b.hi
    ),
    expenses AS (
      SELECT coalesce(sum(e.amount), 0) AS expenses FROM "OperatingExpense" e CROSS JOIN bounds b
      WHERE e."voidedAt" IS NULL AND e."paidAt" >= b.lo AND e."paidAt" < b.hi
    )
    SELECT * FROM orders CROSS JOIN collections CROSS JOIN payouts CROSS JOIN shipments CROSS JOIN returns CROSS JOIN refunds CROSS JOIN expenses
  `;
  return result;
}
