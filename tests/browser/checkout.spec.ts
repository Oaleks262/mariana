import { randomBytes, randomUUID, randomInt } from "node:crypto";
import { expect, test } from "@playwright/test";
import { connectDatabase } from "../../src/server/db";
import { hashAdminPassword } from "../../src/server/admin-auth";
import { saveVerifiedBranch } from "../../src/server/delivery-directory";
import { launchDocumentSlugs } from "../../src/server/store-launch";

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
    for (const document of launchDocumentSlugs) {
      const content = { draftTitle: "Тестовий документ", draftBody: "Чернетка для браузерної перевірки",
        publishedTitle: "Тестовий документ", publishedBody: `Тестові умови ${document} ${key}`, publishedAt: new Date() };
      await db.storePage.upsert({ where: { slug: document }, create: { slug: document, ...content }, update: content });
    }
    const setup = await browser.newPage({ baseURL });
    try {
      await setup.goto("/admin/login");
      await setup.getByLabel("Електронна пошта").fill(mail);
      await setup.getByLabel("Пароль", { exact: true }).fill(password);
      await setup.getByRole("button", { name: "Увійти" }).click();
      await expect(setup.getByRole("heading", { name: "Огляд магазину" })).toBeVisible();
      await setup.goto(`/admin/products?q=${slug}`);
      await setup.locator("details summary").click();
      const variant = setup.getByRole("heading", { name: `Стандарт · ${slug}` }).locator("..");
      await variant.getByLabel("Собівартість, грн", { exact: true }).fill("50,20");
      await variant.getByLabel("Вартість пакування, грн").fill("12");
      await variant.getByLabel("Довжина упакованої одиниці, мм").fill("180");
      await variant.getByLabel("Ширина упакованої одиниці, мм").fill("120");
      await variant.getByLabel("Висота упакованої одиниці, мм").fill("80");
      await variant.getByLabel("Вага упакованої одиниці, г").fill("450");
      await variant.getByRole("button", { name: "Зберегти варіант" }).click();
      await expect(setup.getByRole("status")).toHaveText("Зміни збережено.");
      await setup.goto(`/admin/products?q=${slug}`);
      await setup.locator("details summary").click();
      await setup.locator('input[type="file"][name="image"]').setInputFiles("assets/brand/original-logo.jpg");
      await setup.locator('form').filter({ has: setup.locator('input[type="file"][name="image"]') })
        .locator('input[name="alt"]').fill("Ілюстрація тестового виробу");
      await setup.getByRole("button", { name: "Завантажити фото" }).click();
      await expect(setup.getByRole("status")).toHaveText("Зміни збережено.");
      const image = await db.productImage.findFirstOrThrow({ where: { product: { slug } }, select: { id: true } });
      const imageResponse = await page.request.get(`/api/media/${image.id}?size=thumb`);
      expect(imageResponse.status()).toBe(200);
      expect(imageResponse.headers()["content-type"]).toBe("image/webp");
      await setup.getByRole("link", { name: "Готовність до запуску" }).click();
      await setup.getByRole("checkbox").check();
      await setup.getByRole("button", { name: "Увімкнути приймання замовлень" }).click();
      await expect(setup.getByRole("status")).toHaveText("Приймання замовлень увімкнено.");
    } finally { await setup.close(); }
    await page.goto(`/product/${slug}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.getByRole("button", { name: "Додати в кошик" }).click();
    await expect(page).toHaveURL(/\/cart$/);
    await page.getByRole("link", { name: "До оформлення" }).click();
    await page.getByLabel("Перевізник").selectOption(carrier);
    await page.getByLabel("Населений пункт").fill(city);
    await page.getByRole("button", { name: "Знайти відділення" }).click();
    await page.getByRole("link", { name: new RegExp(address) }).click();
    await expect(page.getByText("Оплата при отриманні (післяплата)").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "умовами замовлення" })).toHaveAttribute("href", "/public-offer");
    await page.getByLabel("Ім’я", { exact: true }).fill("Олена");
    await page.getByLabel("Прізвище", { exact: true }).fill("Тестова");
    await page.getByLabel("Телефон", { exact: true }).fill(phone);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Оформити замовлення" }).click();
    await expect(page.getByRole("heading", { name: "Дякуємо за замовлення!" })).toBeVisible();
    const privateLink = await page.getByRole("link", { name: "Приватне посилання на замовлення" }).getAttribute("href");
    expect(privateLink).toMatch(/^\/order\/tracking#/);
    const order = await db.order.findFirstOrThrow({ where: { phone: `+38${phone}` }, include: { cashOnDelivery: true, items: true } });
    expect(order.carrier).toBe(carrier);
    expect(order.cashOnDelivery?.expectedKopecks).toBe(12500);
    expect(order.cashOnDelivery?.collectedKopecks).toBeNull();
    expect(order.items[0]).toMatchObject({ unitCostKopecks: 5020, packagingKopecks: 1200, packedWeightGrams: 450 });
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
      await staff.goto(privateLink!);
      await staff.getByRole("button", { name: "Показати замовлення за приватним посиланням" }).click();
      await expect(staff.getByText(tracking, { exact: true })).toBeVisible();
      expect(new URL(staff.url()).hash).toBe("");
    } finally { await staff.close(); }
    await page.getByRole("link", { name: "Відстежити замовлення" }).click();
    await expect(page.getByText(tracking, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  } finally { await db.$disconnect(); }
});
