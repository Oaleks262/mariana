import { defineConfig, devices } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Set TEST_DATABASE_URL to a local isolated database named vovkun_e2e.");
const database = new URL(url);
if (!["localhost", "127.0.0.1", "[::1]"].includes(database.hostname) || database.pathname !== "/vovkun_e2e") {
  throw new Error("Browser tests are restricted to a local vovkun_e2e database.");
}
process.env.DATABASE_URL = url;

const baseURL = "http://127.0.0.1:3217";
const localChrome = process.env.E2E_CHROMIUM_PATH;
const standalone = process.env.E2E_STANDALONE === "1";
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 60_000,
  workers: 1,
  use: { baseURL, trace: "retain-on-failure", launchOptions: localChrome ? { executablePath: localChrome } : {} },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: standalone ? "node .next/standalone/server.js" : "npm run dev -- --hostname 127.0.0.1 --port 3217",
    url: `${baseURL}/api/ready`,
    timeout: 60_000,
    env: {
      DATABASE_URL: url, STORE_CHECKOUT_ENABLED: "1", STORE_INDEXABLE: "0",
      STORE_CHECKOUT_MODE: "owner",
      STORAGE_BACKEND: "filesystem", STORAGE_DIRECTORY: resolve("test-results/media-store"),
      HOSTNAME: "127.0.0.1", PORT: "3217",
      STORE_TERMS_VERSION: "browser-test-v1", STORE_TERMS_URL: "https://example.invalid/terms",
      STORE_PRIVACY_URL: "https://example.invalid/privacy", STORE_CHECKOUT_SECRET: randomBytes(32).toString("hex"),
    },
  },
});
