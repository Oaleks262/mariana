import type { Carrier, OrderStatus } from "@prisma/client";
import { normalizedUkrainianPhone } from "./phone.ts";

export const orderStatuses: Record<OrderStatus, string> = {
  NEW: "Сформовано",
  CONFIRMED: "В роботі",
  SHIPPED: "Відправлено",
  CANCELLED: "Скасовано",
};

export const carrierTracking = (carrier: Carrier, trackingNumber: string) => {
  const number = encodeURIComponent(trackingNumber);
  return carrier === "NOVA_POSHTA"
    ? `https://tracking.novaposhta.ua/#/uk/${number}`
    : `https://track.ukrposhta.ua/tracking_UA.html?barcode=${number}`;
};

type TelegramMessage = {
  from?: { id?: unknown; is_bot?: unknown };
  chat?: { id?: unknown; type?: unknown };
  contact?: { phone_number?: unknown; user_id?: unknown; vcard?: unknown };
  forward_origin?: unknown;
  text?: unknown;
};

export function readTelegramMessage(update: unknown) {
  const message = (update as { message?: TelegramMessage } | null)?.message;
  if (!message) return null;
  const id = message.from?.id;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || message.from?.is_bot ||
      message.chat?.type !== "private" || message.chat.id !== id || message.forward_origin) return null;

  const contact = message.contact;
  const phone = contact?.user_id === id && !contact.vcard && typeof contact.phone_number === "string" &&
    contact.phone_number.length <= 40 ? normalizedUkrainianPhone(contact.phone_number) : null;
  return { chatId: String(id), text: typeof message.text === "string" ? message.text.trim() : "", hasContact: Boolean(contact), phone };
}
