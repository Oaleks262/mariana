import { getDatabase } from "../../../../server/db";
import { handleOrderBotUpdate, botRequestAuthorized } from "../../../../server/telegram-order-bot";
import { telegramOrderConfig, telegramPreviewConfig } from "../../../../server/telegram-order-config";
import { handlePreviewBotUpdate } from "../../../../server/telegram-order-preview";

export async function POST(request: Request) {
  const config = telegramOrderConfig();
  const preview = telegramPreviewConfig();
  const secret = config?.webhookSecret ?? preview?.secret;
  if (!secret || !botRequestAuthorized(request.headers.get("x-telegram-bot-api-secret-token"), secret)) {
    return new Response(null, { status: 404 });
  }
  const db = getDatabase();
  if (!db) return new Response(null, { status: 503 });
  const update = await request.json().catch(() => null);
  const reply = preview ? await handlePreviewBotUpdate(db, update) : await handleOrderBotUpdate(db, update);
  return reply ? Response.json(reply) : new Response(null, { status: 204 });
}
