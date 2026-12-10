import { timingSafeEqual } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { carrierTracking, orderStatuses, readTelegramMessage } from "../domain/telegram-orders.ts";
import { carrierNames } from "./delivery-directory.ts";
import { telegramSupportButton, telegramSupportReply } from "../domain/telegram-support.ts";

const contactLifetime = 30 * 24 * 60 * 60 * 1_000;
const dateFormat = new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", dateStyle: "short" });
const orderButton = "Мої замовлення";
const disconnectButton = "Від’єднати номер";
const pageSize = 5;

export function botRequestAuthorized(provided: string | null, expected: string) {
  if (!provided || provided.length !== expected.length) return false;
  const received = Buffer.from(provided);
  const secret = Buffer.from(expected);
  return received.length === secret.length && timingSafeEqual(received, secret);
}

export async function handleOrderBotUpdate(db: PrismaClient, update: unknown, now = new Date()) {
  const message = readTelegramMessage(update);
  if (!message) return null;
  const { chatId, text, phone, hasContact } = message;
  const support = telegramSupportReply(chatId, text);
  if (support) return support;
  const reply = (body: string, verified: boolean) => ({
    method: "sendMessage", chat_id: chatId, text: body, protect_content: true,
    reply_markup: { resize_keyboard: true,
      keyboard: [
        ...(verified ? [[{ text: orderButton }], [{ text: disconnectButton }]]
          : [[{ text: "Поділитися своїм номером", request_contact: true }]]),
        [{ text: telegramSupportButton }],
      ],
    },
  });
  const requestContact = "Поділіться номером свого акаунта Telegram, який ви вказали в замовленні. Тоді бот покаже замовлення й зможе повідомити про відправлення. Підтвердження діє 30 днів. Номер можна від’єднати будь-коли.";

  if (text === "/stop" || text === disconnectButton) {
    await db.telegramOrderContact.deleteMany({ where: { chatId } });
    return reply("Номер від’єднано. Щоб знову отримати доступ, підтвердьте номер.", false);
  }
  if (hasContact && !phone) return reply("Скористайтеся кнопкою, щоб поділитися номером власного акаунта Telegram.", false);
  if (phone) {
    await db.$transaction(async tx => {
      await tx.telegramOrderContact.deleteMany({ where: { phone, chatId: { not: chatId } } });
      await tx.telegramOrderContact.upsert({
        where: { chatId }, create: { chatId, phone, expiresAt: new Date(+now + contactLifetime) },
        update: { phone, expiresAt: new Date(+now + contactLifetime) },
      });
    });
  }
  const contact = await db.telegramOrderContact.findFirst({ where: { chatId, expiresAt: { gt: now } }, select: { phone: true } });
  if (!contact) return reply(requestContact, false);

  const command = text.match(/^\/orders(?:[_ ](\d{1,6}))?$/);
  const page = Math.max(1, Number(command?.[1] ?? 1));
  const orders = await db.order.findMany({
    where: { phone: contact.phone }, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: pageSize + 1, skip: (page - 1) * pageSize,
    select: { id: true, status: true, carrier: true, createdAt: true, shipment: { select: { trackingNumber: true } } },
  });
  if (!orders.length) return reply(page === 1
    ? "За підтвердженим номером ще немає замовлень. Перевірте, який номер указали при оформленні."
    : "На цій сторінці немає замовлень. Натисніть «Мої замовлення», щоб повернутися до першої сторінки.", true);

  const visible = orders.slice(0, pageSize);
  const lines = visible.map((order, index) =>
    [`${(page - 1) * pageSize + index + 1}. Замовлення ${order.id}`,
      `${dateFormat.format(order.createdAt)} · ${orderStatuses[order.status]}`,
      order.shipment ? `${carrierNames[order.carrier]} · ТТН ${order.shipment.trackingNumber}\n${carrierTracking(order.carrier, order.shipment.trackingNumber)}` : null,
    ].filter(Boolean).join("\n"));
  const navigation = [
    page > 1 ? `Попередня сторінка /orders_${page - 1}` : "",
    orders.length > pageSize ? `Наступна сторінка /orders_${page + 1}` : "",
  ].filter(Boolean);
  return { ...reply(["Мої замовлення", ...lines, ...navigation].join("\n\n"), true), link_preview_options: { is_disabled: true } };
}
