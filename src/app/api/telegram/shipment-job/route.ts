import { getDatabase } from "../../../../server/db";
import { botRequestAuthorized } from "../../../../server/telegram-order-bot";
import { telegramOrderConfig } from "../../../../server/telegram-order-config";
import { sendTelegramShipmentNotices } from "../../../../server/telegram-shipment-notices";

export async function POST(request: Request) {
  const config = telegramOrderConfig();
  if (!config || !botRequestAuthorized(request.headers.get("x-order-job-secret"), config.jobSecret)) {
    return new Response(null, { status: 404 });
  }
  const db = getDatabase();
  if (!db) return new Response(null, { status: 503 });
  return Response.json(await sendTelegramShipmentNotices(db, config.token));
}
