import { stagingDemoEnabled } from "./staging-demo.ts";

export function telegramOrderConfig() {
  const { STORE_ORDER_BOT_TOKEN: token, STORE_ORDER_BOT_USERNAME: username,
    STORE_ORDER_BOT_WEBHOOK_SECRET: webhookSecret, STORE_ORDER_BOT_JOB_SECRET: jobSecret } = process.env;
  if (process.env.STORE_STAGING_DEMO === "1" || !token || !/^\d+:[\w-]+$/.test(token) ||
      !username || !/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(username) ||
      !webhookSecret || !/^[\w-]{32,256}$/.test(webhookSecret) ||
      !jobSecret || !/^[\w-]{32,256}$/.test(jobSecret) || jobSecret === webhookSecret) return null;
  return { token, username, webhookSecret, jobSecret };
}

export function telegramPreviewConfig() {
  const { STORE_ORDER_BOT_PREVIEW_SECRET: secret, STORE_ORDER_BOT_PREVIEW_UNTIL: until,
    STORE_ORDER_BOT_USERNAME: username } = process.env;
  if (!stagingDemoEnabled() || !secret || !/^[\w-]{32,256}$/.test(secret) ||
      !until || !(Date.parse(until) > Date.now()) || !username || !/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(username)) return null;
  return { secret, until: new Date(until), username };
}

export function telegramSupportUrl() {
  const bot = telegramOrderConfig() ?? telegramPreviewConfig();
  return bot ? `https://t.me/${bot.username}?start=support` : null;
}
