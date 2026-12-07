import { randomBytes, randomUUID, randomInt } from "node:crypto";
import { expect, test } from "@playwright/test";
import { connectDatabase } from "../../src/server/db";
import { hashAdminPassword } from "../../src/server/admin-auth";
import { saveVerifiedBranch } from "../../src/server/delivery-directory";

test("guest COD order reaches the owner and the buyer can track manual dispatch", async ({ page, browser, baseURL, isMobile }) => {
  const database = process.env.TEST_DATABASE_URL;
  if (!database) throw new Error("Isolated database is required.");
  const db = connectDatabase(database);
  const carrier = isMobile ? "UKRPOSHTA" : "NOVA_POSHTA";
  const key = randomBytes(5).toString("hex");
  const slug = `browser-${key}`;
  const city = `Тестове місто ${key}`;
  const address = `Тестове відділення ${key}`;
  const password = randomBytes(16).toString("hex");
  const mail = `${key}@example.invalid`;
  const phone = `050${String(randomInt(10_000_000)).padStart(7, "0")}`;
  const tracking = randomBytes(7).toString("hex").toUpperCase();
  try {
    const owner = await db.adminUser.create({ data: { email: mail, role: "OWNER", passwordHash: await hashAdminPassword(password) } });
    const branch = await saveVerifiedBranch(db, owner.id, {
      carrier, providerReference: randomUUID(), settlement: city, address, evidence: "Браузерний тест",
    });
    expect(branch).not.toBeNull();
    await db.product.create({ data: {
      slug, name: `Тестовий виріб ${key}`, description: "Фікстура лише для браузерного тесту.", status: "PUBLISHED",
      category: { create: { slug, name: `Тестова категорія ${key}` } },
      variants: { create: { name: "Стандарт", sku: slug, availableQuantity: 2, priceKopecks: 12500 } },
    } });
    await page.goto(`/product/${slug}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.getByRole("button", { name: "Додати в кошик" }).click();
    await page.getByRole("link", { name: "До оформлення" }).click();
    await page.getByLabel("Перевізник").selectOption(carrier);
    await page.getByLabel("Населений пункт").fill(city);
    await page.getByRole("button", { name: "Знайти відділення" }).click();
    await page.getByRole("link", { name: new RegExp(address) }).click();
    await expect(page.getByText("Оплата при отриманні (післяплата)").first()).toBeVisible();
    await page.getByLabel("Ім’я", { exact: true }).fill("Олена");
    await page.getByLabel("Прізвище", { exact: true }).fill("Тестова");
    await page.getByLabel("Телефон", { exact: true }).fill(phone);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Оформити замовлення" }).click();
    await expect(page.getByRole("heading", { name: "Дякуємо за замовлення!" })).toBeVisible();
    const order = await db.order.findFirstOrThrow({ where: { phone: `+38${phone}` }, include: { cashOnDelivery: true } });
    expect(order.carrier).toBe(carrier);
    expect(order.cashOnDelivery?.expectedKopecks).toBe(12500);
    expect(order.cashOnDelivery?.collectedKopecks).toBeNull();
    const staff = await browser.newPage({ baseURL });
    try {
      await staff.goto("/admin/login");
      await staff.getByLabel("Електронна пошта").fill(mail);
      await staff.getByLabel("Пароль", { exact: true }).fill(password);
      await staff.getByRole("button", { name: "Увійти" }).click();
      await expect(staff.getByRole("heading", { name: "Огляд магазину" })).toBeVisible();
      const url = `/admin/orders?number=${order.id}`;
      await staff.goto(url);
      await staff.locator("details summary").click();
      await staff.getByRole("button", { name: "Підтвердити замовлення" }).click();
      await expect(staff.getByRole("status")).toHaveText("Замовлення підтверджено.");
      await staff.goto(url);
      await staff.locator("details summary").click();
      await staff.getByLabel("Номер накладної").fill(tracking);
      await staff.getByRole("button", { name: "Зберегти й позначити відправленим" }).click();
      await expect(staff.getByRole("status")).toContainText("Номер накладної збережено");
      await staff.goto("/order/tracking");
      await expect(staff.getByText(tracking, { exact: true })).toHaveCount(0);
    } finally { await staff.close(); }
    await page.getByRole("link", { name: "Відстежити замовлення" }).click();
    await expect(page.getByText(tracking, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  } finally { await db.$disconnect(); }
});
