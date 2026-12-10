const { APP_URL, STORE_ORDER_BOT_TOKEN, STORE_ORDER_BOT_USERNAME } = process.env;
const preview = process.argv[2] === "--preview";
const webhookSecret = preview ? process.env.STORE_ORDER_BOT_PREVIEW_SECRET : process.env.STORE_ORDER_BOT_WEBHOOK_SECRET;

async function call(method, body) {
  const response = await fetch(`https://api.telegram.org/bot${STORE_ORDER_BOT_TOKEN}/${method}`, {
    method: "POST", ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    redirect: "error", signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  const json = await response?.json().catch(() => null);
  if (!response?.ok || !json?.ok) {
    throw new Error(response
      ? `Telegram не підтвердив операцію ${method} (HTTP ${response.status}).`
      : `Не вдалося з’єднатися з Telegram під час ${method}.`);
  }
  return json.result;
}

try {
  const url = new URL(APP_URL ?? "");
  if (url.protocol !== "https:" || url.username || url.password ||
      !/^\d+:[\w-]+$/.test(STORE_ORDER_BOT_TOKEN ?? "") ||
      !/^[\w-]{32,256}$/.test(webhookSecret ?? "") ||
      !STORE_ORDER_BOT_USERNAME) throw new Error("Перевірте приватну конфігурацію бота.");
  const bot = await call("getMe");
  if (bot.username?.toLowerCase() !== STORE_ORDER_BOT_USERNAME.toLowerCase()) {
    throw new Error("Ім’я бота не відповідає токену.");
  }
  const existing = await call("getWebhookInfo");
  const webhook = new URL("/api/telegram/orders", url).href;
  if (existing.url && existing.url !== webhook) throw new Error("Цей бот уже підключений до іншого вебхука.");
  await call("setMyCommands", { commands: preview ? [
    { command: "start", description: "Перевірити тестове замовлення" },
    { command: "help", description: "Підтримка" },
  ] : [
    { command: "orders", description: "Мої замовлення" },
    { command: "stop", description: "Від’єднати номер" },
    { command: "help", description: "Підтримка" },
  ] });
  await call("setWebhook", {
    url: webhook, secret_token: webhookSecret, allowed_updates: ["message"], max_connections: 1,
  });
  console.log("Telegram підтвердив налаштування команд і вебхука.");
} catch (error) {
  console.error(error instanceof Error && error.message !== "Invalid URL" ? error.message : "Перевірте APP_URL.");
  process.exitCode = 1;
}
