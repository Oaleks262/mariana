import { studioInstagram } from "./store-content.ts";

export const telegramSupportButton = "Підтримка";

export function telegramSupportReply(chatId: string, text: string) {
  if (text !== telegramSupportButton && text !== "/help" && text !== "/start support") return null;
  return {
    method: "sendMessage", chat_id: chatId,
    text: "Напишіть команді Vovkun Gypsum Studio в Instagram. Якщо питання стосується замовлення, вкажіть його номер.",
    reply_markup: { inline_keyboard: [[{ text: "Написати в Instagram", url: studioInstagram }]] },
    protect_content: true,
  };
}
