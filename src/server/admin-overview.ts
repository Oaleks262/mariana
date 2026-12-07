import type { OrderStatus, PrismaClient } from "@prisma/client";

export async function loadOwnerMetrics(db: PrismaClient) {
  const [orders, financialRows, lowStock] = await db.$transaction([
    db.$queryRaw<{ status: OrderStatus; count: bigint }[]>`SELECT status, count(*) FROM "Order" GROUP BY status`,
    db.$queryRaw<{ orderValue: bigint; collected: bigint; net: bigint; deductions: bigint; pending: bigint }[]>`
      WITH payout AS (
        SELECT "orderId", sum("settledKopecks") AS net, sum("deductedKopecks") AS deductions
        FROM "Settlement" GROUP BY "orderId"
      )
      SELECT
        coalesce(sum(c."expectedKopecks") FILTER (WHERE o.status <> 'CANCELLED'), 0)::bigint AS "orderValue",
        coalesce(sum(c."collectedKopecks"), 0)::bigint AS collected,
        coalesce(sum(p.net), 0)::bigint AS net,
        coalesce(sum(p.deductions), 0)::bigint AS deductions,
        coalesce(sum(greatest(c."collectedKopecks" - coalesce(p.net, 0) - coalesce(p.deductions, 0), 0))
          FILTER (WHERE c."collectedKopecks" IS NOT NULL), 0)::bigint AS pending
      FROM "CashOnDeliveryRecord" c JOIN "Order" o ON o.id = c."orderId"
      LEFT JOIN payout p ON p."orderId" = c."orderId"
    `,
    db.productVariant.count({ where: { active: true, availableQuantity: { lte: 2 }, product: { status: "PUBLISHED" } } }),
  ], { isolationLevel: "RepeatableRead" });
  return {
    orders: Object.fromEntries(orders.map(group => [group.status, Number(group.count)])),
    financial: financialRows[0], lowStock,
  };
}
