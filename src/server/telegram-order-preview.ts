import type { PrismaClient } from "@prisma/client";
import { orderStatuses, readTelegramMessage } from "../domain/telegram-orders.ts";
import { carrierNames } from "./delivery-directory.ts";
import { telegramSupportButton, telegramSupportReply } from "../domain/telegram-support.ts";

export const previewOrderTerms = "telegram-preview";
export const previewOrderLimit = 12;

export async function handlePreviewBotUpdate(db: PrismaClient, update: unknown) {
  const message = readTelegramMessage(update);
  if (!message) return null;
  const support = telegramSupportReply(message.chatId, message.text);
  if (support) return support;
  const orders = message.phone ? await db.order.findMany({
    where: { phone: message.phone, termsVersion: previewOrderTerms, reservationExpiresAt: { gt: new Date() } },
    take: previewOrderLimit, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, status: true, carrier: true, deliveryAddress: true, shipment: { select: { trackingNumber: true } } },
  }) : [];
  const summaries = orders.map(order => [
    `Тестове замовлення №${order.id.slice(-8).toUpperCase()} · ${orderStatuses[order.status]}`,
    `${carrierNames[order.carrier]} · ${order.deliveryAddress.slice(0, 100)}`,
    order.shipment ? `Тестова ТТН ${order.shipment.trackingNumber}` : null,
  ].filter(Boolean).join("\n"));
  const text = summaries.length ? [...summaries, "Тестові посилки не відправляємо. Оплати немає."].join("\n\n")
    : message.phone ? "За підтвердженим номером активних тестових замовлень поки немає."
      : "Тест Vovkun Gypsum Studio. Поділіться власним номером Telegram, щоб переглянути свої тестові замовлення.";
  return {
    method: "sendMessage", chat_id: message.chatId, text, protect_content: true,
    reply_markup: { resize_keyboard: true, keyboard: [[{ text: "Мої тестові замовлення", request_contact: true }], [{ text: telegramSupportButton }]] },
  };
}
