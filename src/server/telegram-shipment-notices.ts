import type { PrismaClient } from "@prisma/client";
import { carrierTracking } from "../domain/telegram-orders.ts";
import { carrierNames } from "./delivery-directory.ts";

export async function sendTelegramShipmentNotices(db: PrismaClient, token: string, now = new Date()) {
  // An interrupted send can already have reached Telegram. Do not repeat an ambiguous delivery.
  await db.telegramShipmentNotice.updateMany({
    where: { status: "SENDING", nextAttemptAt: { lte: now } }, data: { status: "UNKNOWN" },
  });
  const due = await db.telegramShipmentNotice.findMany({
    where: { status: "QUEUED", nextAttemptAt: { lte: now } }, take: 5,
    orderBy: [{ nextAttemptAt: "asc" }, { orderId: "asc" }],
    include: { shipment: { select: { carrier: true, trackingNumber: true, order: { select: { phone: true } } } } },
  });
  const counts = { sent: 0, retry: 0, failed: 0, skipped: 0, unknown: 0 };
  for (const notice of due) {
    const attempts = notice.attempts + 1;
    const claimed = await db.telegramShipmentNotice.updateMany({
      where: { orderId: notice.orderId, attempts: notice.attempts, status: "QUEUED", nextAttemptAt: { lte: now } },
      data: { status: "SENDING", attempts, nextAttemptAt: new Date(Date.now() + 120_000) },
    });
    if (!claimed.count) continue;
    const update = (status: string, nextAttemptAt = now) => db.telegramShipmentNotice.updateMany({
      where: { orderId: notice.orderId, status: "SENDING", attempts }, data: { status, nextAttemptAt },
    });
    const contact = await db.telegramOrderContact.findFirst({
      where: { chatId: notice.chatId, phone: notice.shipment.order.phone, expiresAt: { gt: new Date() } },
      select: { chatId: true },
    });
    if (!contact) {
      await update("SKIPPED");
      counts.skipped++;
      continue;
    }
    const { carrier, trackingNumber } = notice.shipment;
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" }, redirect: "error", signal: AbortSignal.timeout(6_000),
      body: JSON.stringify({
        chat_id: notice.chatId, protect_content: true,
        text: `Замовлення ${notice.orderId} відправлено.\n${carrierNames[carrier]} · ТТН ${trackingNumber}`,
        reply_markup: { inline_keyboard: [[{ text: "Відстежити посилку", url: carrierTracking(carrier, trackingNumber) }]] },
      }),
    }).catch(() => null);
    const result = await response?.json().catch(() => null) as
      { ok?: boolean; error_code?: number; parameters?: { retry_after?: number } } | null | undefined;
    if (response?.ok && result?.ok === true) {
      await update("SENT");
      counts.sent++;
    } else if (result?.ok === false && result.error_code === 429 && attempts < 5) {
      const seconds = Math.max(60, Math.min(86_400, Number(result.parameters?.retry_after) || 0));
      await update("QUEUED", new Date(Date.now() + seconds * 1000));
      counts.retry++;
    } else if (result?.ok === false && response && response.status < 500) {
      await update("FAILED");
      counts.failed++;
    } else {
      await update("UNKNOWN");
      counts.unknown++;
    }
  }
  return counts;
}
