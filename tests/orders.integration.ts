import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { connectDatabase } from "../src/server/db.ts";
import { confirmOrder, createOrder, releaseExpiredBatch, releaseExpiredOrder } from "../src/server/orders.ts";
import { adminForToken, hashAdminPassword, revokeAdminToken, signInAdmin } from "../src/server/admin-auth.ts";
import { getMediaStorage } from "../src/server/media-storage.ts";
import { disableVerifiedBranch, findVerifiedBranches, listDeliverySettlements, saveVerifiedBranch, saveVerifiedBranches } from "../src/server/delivery-directory.ts";
import { dispatchOrder } from "../src/server/manual-shipment.ts";
import { recordCollection, recordPayout } from "../src/server/cod-ledger.ts";
import { businessDay, codSummary } from "../src/domain/cod-ledger.ts";
import { loadOwnerMetrics } from "../src/server/admin-overview.ts";
import { addAdminUser, setAdminEnabled } from "../src/server/admin-users.ts";
import { cancelBeforeDispatch, inspectReturn, openReturn, recordManualRefund } from "../src/server/returns.ts";
import { storePageCommand } from "../src/server/store-content.ts";
import { addProductionTask, advanceProduction } from "../src/server/production.ts";
import { periodReport, reportPeriod } from "../src/server/admin-period.ts";
import { saveExpense, voidExpense } from "../src/server/admin-expenses.ts";
import { handleOrderBotUpdate } from "../src/server/telegram-order-bot.ts";
import { sendTelegramShipmentNotices } from "../src/server/telegram-shipment-notices.ts";
import { activeOwnerTermsVersion, changeStoreLaunch, launchDocumentSlugs, loadStoreLaunch } from "../src/server/store-launch.ts";

test("Telegram order history requires the sender's own contact and dispatch queues a single notice", async t => {
  assert.ok(process.env.TEST_DATABASE_URL);
  const db = connectDatabase(process.env.TEST_DATABASE_URL);
  const now = new Date();
  const chatId = 111222333;
  const otherChatId = 111222334;
  const phone = "+380000041010";
  const otherPhone = "+380000041011";
  const fixture = {
    firstName: "Тест", lastName: "Покупець", requestFingerprint: "fixture", termsVersion: "test", acceptedAt: now,
    reservationExpiresAt: new Date(+now + 86_400_000), carrier: "NOVA_POSHTA" as const, locationReference: "test", deliveryAddress: "Прихована адреса",
  };
  const update = (id: number, payload: object, type = "private") => ({
    message: { from: { id, is_bot: false }, chat: { id, type }, ...payload },
  });
  const shared = (number: string, id: number) => ({ contact: { phone_number: number, user_id: id } });
  const savedEnv = { ...process.env };
  Object.assign(process.env, {
    STORE_ORDER_BOT_TOKEN: "123456:fixture-token", STORE_ORDER_BOT_USERNAME: "fixture_order_bot",
    STORE_ORDER_BOT_WEBHOOK_SECRET: "a".repeat(32), STORE_ORDER_BOT_JOB_SECRET: "b".repeat(32),
  });
  try {
    const first = await db.order.create({ data: { ...fixture, idempotencyKey: randomUUID(), phone, status: "CONFIRMED" } });
    const second = await db.order.create({ data: { ...fixture, idempotencyKey: randomUUID(), phone } });
    const foreign = await db.order.create({ data: { ...fixture, idempotencyKey: randomUUID(), phone: otherPhone } });
    const owner = await db.adminUser.create({ data: { email: `${randomUUID()}@example.invalid`, passwordHash: "fixture", role: "OWNER" } });
    const support = await handleOrderBotUpdate(db, update(chatId, { text: "/start support" }));
    assert.match(JSON.stringify(support), /instagram\.com\/vovkun_gypsum_studio/);
    assert.doesNotMatch(support!.text, new RegExp(first.id));
    assert.doesNotMatch((await handleOrderBotUpdate(db, update(chatId, { text: phone })))!.text, new RegExp(first.id));
    assert.equal(await handleOrderBotUpdate(db, update(chatId, shared(phone, chatId), "group")), null);
    assert.match((await handleOrderBotUpdate(db, update(otherChatId, shared(phone, chatId))))!.text, /власного акаунта/);
    const history = await handleOrderBotUpdate(db, update(chatId, shared(phone, chatId)));
    assert.ok(history);
    assert.ok(history.text.includes(first.id) && history.text.includes(second.id));
    assert.ok(history.text.includes("В роботі") && history.text.includes("Сформовано"));
    assert.ok(!history.text.includes(foreign.id) && !history.text.includes(fixture.deliveryAddress));

    const tracking = `T${randomUUID().replaceAll("-", "").slice(0, 20)}`.toUpperCase();
    assert.equal(await dispatchOrder(db, owner.id, first.id, tracking), "saved");
    assert.equal(await dispatchOrder(db, owner.id, first.id, tracking), "saved");
    assert.equal(await db.telegramShipmentNotice.count({ where: { orderId: first.id } }), 1);
    assert.match((await handleOrderBotUpdate(db, update(chatId, { text: "/orders" })))!.text, new RegExp(tracking));
    const push = t.mock.method(globalThis, "fetch", async (url: string, request: RequestInit) => {
      assert.equal(url, "https://api.telegram.org/bot123456:fixture-token/sendMessage");
      const body = JSON.parse(String(request.body));
      assert.equal(body.chat_id, String(chatId));
      assert.match(body.text, new RegExp(tracking));
      return Response.json({ ok: true });
    });
    const runs = await Promise.all([sendTelegramShipmentNotices(db, process.env.STORE_ORDER_BOT_TOKEN!), sendTelegramShipmentNotices(db, process.env.STORE_ORDER_BOT_TOKEN!)]);
    assert.equal(runs.reduce((sent, run) => sent + run.sent, 0), 1);
    assert.equal(push.mock.callCount(), 1);
    await handleOrderBotUpdate(db, update(chatId, { text: "/stop" }));
    assert.doesNotMatch((await handleOrderBotUpdate(db, update(chatId, { text: "/orders" })))!.text, new RegExp(tracking));
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
    Object.assign(process.env, savedEnv);
    try {
      const orders = await db.order.findMany({ where: { phone: { in: [phone, otherPhone] } }, select: { id: true } });
      const ids = orders.map(order => order.id);
      await db.$transaction([
        db.telegramOrderContact.deleteMany({ where: { chatId: { in: [String(chatId), String(otherChatId)] } } }),
        db.adminAudit.deleteMany({ where: { targetId: { in: ids } } }),
        db.manualShipment.deleteMany({ where: { orderId: { in: ids } } }),
        db.order.deleteMany({ where: { id: { in: ids } } }),
      ]);
    } finally {
      await db.$disconnect();
    }
  }
});

test("S3 adapter writes, reads and deletes a signed object on a local test server", async () => {
  const objects = new Map<string, Buffer>();
  const server = createServer(async (request, response) => {
    if (!request.headers.authorization?.startsWith("AWS4-HMAC-SHA256 Credential=fixture-key/") || !request.url) {
      response.writeHead(403).end();
      return;
    }
    const key = new URL(request.url, "http://localhost").pathname;
    if (request.method === "PUT") {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk);
      objects.set(key, Buffer.concat(chunks));
      response.writeHead(200).end();
    } else if (request.method === "GET" && objects.has(key)) {
      response.writeHead(200, { "content-type": "image/webp" }).end(objects.get(key));
    } else if (request.method === "DELETE") {
      objects.delete(key);
      response.writeHead(204).end();
    } else response.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    process.env.STORAGE_ENDPOINT = `http://127.0.0.1:${address.port}`;
    process.env.STORAGE_BUCKET = "fixture";
    process.env.STORAGE_ACCESS_KEY = "fixture-key";
    process.env.STORAGE_SECRET_KEY = "test-secret";
    const storage = getMediaStorage();
    assert.ok(storage);
    const id = randomUUID();
    const bytes = Buffer.from([1, 2, 3]);
    await storage.put(id, "thumb", bytes);
    assert.deepEqual(objects.get(`/fixture/product-images/${id}/thumb.webp`), bytes);
    const object = await storage.get(id, "thumb");
    assert.deepEqual(Array.from(await object.Body!.transformToByteArray()), [1, 2, 3]);
    await storage.remove(id, "thumb");
    assert.equal(objects.size, 0);
  } finally {
    for (const variable of ["STORAGE_ENDPOINT", "STORAGE_BUCKET", "STORAGE_ACCESS_KEY", "STORAGE_SECRET_KEY"]) delete process.env[variable];
    server.close();
    await once(server, "close");
  }
});

test("admin sessions enforce password, account limits, expiry and revocation", async () => {
  const url = process.env.TEST_DATABASE_URL;
  assert.ok(url);
  const db = connectDatabase(url);
  try {
    const email = `${randomUUID()}@example.invalid`;
    const password = "тестовий пароль 01!";
    const user = await db.adminUser.create({
      data: { email, passwordHash: await hashAdminPassword(password), role: "CONTENT" },
    });
    const now = new Date("2026-12-07T12:00:00Z");
    assert.equal(await signInAdmin(db, email, "incorrect", now), null);
    const token = await signInAdmin(db, email, password, now);
    assert.ok(token);
    assert.deepEqual(await adminForToken(db, token, now), { id: user.id, role: "CONTENT" });
    assert.equal(await adminForToken(db, token, new Date(now.getTime() + 8 * 3600_000)), null);
    await revokeAdminToken(db, token);
    assert.equal(await adminForToken(db, token, now), null);
    for (let i = 0; i < 6; i++) assert.equal(await signInAdmin(db, email, "incorrect", now), null);
    assert.equal(await signInAdmin(db, email, password, now), null);
    const owner = await db.adminUser.create({
      data: { email: `${randomUUID()}@example.invalid`, role: "OWNER", passwordHash: "fixture" },
    });
    const invite = { email: `${randomUUID()}@example.invalid`, role: "CONTENT" as const, password };
    assert.equal(await addAdminUser(db, user.id, invite), "permission");
    assert.equal(await addAdminUser(db, owner.id, invite), "saved");
    assert.equal(await addAdminUser(db, owner.id, invite), "duplicate");
    assert.equal(await setAdminEnabled(db, owner.id, owner.id.toUpperCase(), false), "self");
    const added = await db.adminUser.findUniqueOrThrow({ where: { email: invite.email } });
    const addedToken = await signInAdmin(db, invite.email, password, now);
    assert.ok(addedToken);
    assert.equal(await setAdminEnabled(db, owner.id, added.id, false), "saved");
    assert.equal(await db.adminSession.count({ where: { userId: added.id } }), 0);
    assert.equal(await adminForToken(db, addedToken, now), null);
    assert.equal(await signInAdmin(db, invite.email, password, now), null);
  } finally {
    await db.$disconnect();
  }
});

test("PostgreSQL reserves one unit, deduplicates orders and releases stock once", async () => {
  const url = process.env.TEST_DATABASE_URL;
  assert.ok(url, "Set TEST_DATABASE_URL to an isolated, migrated test database.");
  const db = connectDatabase(url);
  try {
    const category = await db.category.create({ data: { slug: randomUUID(), name: "Тестова категорія" } });
    const variant = await db.productVariant.create({ data: {
      sku: randomUUID(), name: "Стандарт", priceKopecks: 12500, availableQuantity: 1,
      product: { create: { name: "Тестовий товар", slug: randomUUID(), description: "", status: "PUBLISHED", categoryId: category.id } },
    } });
    process.env.DATABASE_URL = url;
    const cover = await db.productImage.create({ data: {
      productId: variant.productId, alt: "Тестова обкладинка", position: 1, width: 400, height: 300,
    } });
    await db.productImage.create({ data: {
      productId: variant.productId, alt: "Приховане фото", position: 0, width: 400, height: 300, removedAt: new Date(),
    } });
    const { listProducts, getProduct, getCartProducts, getWishlistProducts } = await import("../src/server/catalog.ts");
    const result = await listProducts({ query: "ТЕСТОВИЙ ТОВАР", category: category.slug, sort: "price-asc", page: 1 });
    assert.equal(result.total, 1);
    assert.equal(result.cards[0].kopecks, 12500);
    assert.deepEqual(result.cards[0].cover, { id: cover.id, alt: cover.alt });
    assert.equal((await getProduct(result.cards[0].slug))?.variants[0].id, variant.id);
    assert.deepEqual((await getProduct(result.cards[0].slug))?.images.map(image => image.id), [cover.id]);
    assert.equal((await getCartProducts([variant.id]))[0].availableQuantity, 1);
    assert.equal((await getWishlistProducts([result.cards[0].slug]))[0].available, true);
    const actor = await db.adminUser.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "fixture", role: "OWNER" },
    });
    const input = {
      carrier: "NOVA_POSHTA" as const, providerReference: randomUUID(), settlement: `Тестове місто ${randomUUID()}`,
      address: "Тестове відділення", branchNumber: "15", evidence: "Підтвердження у тесті",
    };
    const pending = await db.shippingLocation.create({ data: {
      carrier: input.carrier, providerReference: input.providerReference, settlement: input.settlement, address: input.address,
      enabled: true, cashOnDelivery: true, verifiedUntil: new Date(Date.now() + 60_000),
    } });
    const query = { carrier: input.carrier, settlement: input.settlement.toLocaleUpperCase("uk") };
    assert.deepEqual(await findVerifiedBranches(db, query), []);
    const editor = await db.adminUser.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "fixture", role: "CONTENT" },
    });
    assert.equal(await saveVerifiedBranch(db, editor.id, input), null);
    const location = await saveVerifiedBranch(db, actor.id, input);
    assert.ok(location);
    assert.equal(location.id, pending.id);
    assert.deepEqual((await findVerifiedBranches(db, query)).map(branch => branch.id), [location.id]);
    assert.deepEqual((await findVerifiedBranches(db, { ...query, branchQuery: "15" })).map(branch => branch.id), [location.id]);
    assert.deepEqual((await findVerifiedBranches(db, { ...query, branchQuery: "ВІДДІЛЕННЯ" })).map(branch => branch.id), [location.id]);
    assert.deepEqual(await findVerifiedBranches(db, { ...query, branchQuery: "99" }), []);
    assert.ok((await listDeliverySettlements(db, input.carrier)).some(item => item.settlement === location.settlement));
    const bulk = {
      carrier: input.carrier, evidence: input.evidence,
      branches: [
        { providerReference: randomUUID(), settlement: "Тестове село", address: "Тестова вул., 2" },
        { providerReference: randomUUID(), settlement: "Тестове селище", address: "Тестова вул., 3", branchNumber: "3" },
      ],
    };
    assert.equal(await saveVerifiedBranches(db, actor.id, { ...bulk, branches: [...bulk.branches, bulk.branches[0]] }), null);
    assert.equal(await db.shippingLocation.count({ where: { providerReference: { in: bulk.branches.map(row => row.providerReference) } } }), 0);
    assert.equal(await saveVerifiedBranches(db, editor.id, bulk), null);
    const imported = await saveVerifiedBranches(db, actor.id, bulk);
    assert.equal(imported?.length, 2);
    assert.deepEqual((await saveVerifiedBranches(db, actor.id, bulk))?.map(row => row.id), imported?.map(row => row.id));
    assert.equal(await db.adminAudit.count({ where: { action: "delivery.branch.verify", targetId: { in: imported?.map(row => row.id) ?? [] } } }), 4);
    assert.deepEqual(await findVerifiedBranches(db, { ...query, now: location.verifiedUntil }), []);
    const request = {
      idempotencyKey: randomUUID(), firstName: "Ім’я", lastName: "Прізвище", phone: "0501234567",
      acceptedTermsVersion: "test", locationId: location.id, lines: [{ variantId: variant.id, quantity: 1 }],
    };
    await assert.rejects(createOrder(db, {
      ...request, lines: [{ variantId: variant.id, quantity: 1, expectedPriceKopecks: 1 }],
    }, "test"), /Ціна або залишок/);
    assert.equal((await db.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).availableQuantity, 1);
    const competingRequest = { ...request, idempotencyKey: randomUUID() };
    const [first, duplicate, competing] = await Promise.allSettled([
      createOrder(db, request, "test"), createOrder(db, request, "test"),
      createOrder(db, competingRequest, "test"),
    ]);
    if (competing.status === "fulfilled") {
      assert.equal(first.status, "rejected");
      assert.equal(duplicate.status, "rejected");
    } else {
      assert.equal(first.status, "fulfilled");
      assert.equal(duplicate.status, "fulfilled");
      assert.deepEqual(first.value, duplicate.value);
    }
    const winner = first.status === "fulfilled" ? first : competing;
    assert.equal(winner.status, "fulfilled");
    const winningRequest = first.status === "fulfilled" ? request : competingRequest;
    assert.deepEqual(await createOrder(db, winningRequest, "test"), winner.value);
    await assert.rejects(
      createOrder(db, { ...winningRequest, firstName: "Інше ім’я" }, "test"),
      /уже використано/,
    );
    const order = await db.order.findUniqueOrThrow({ where: { id: winner.value.id }, include: { cashOnDelivery: true } });
    assert.equal(order.paymentMethod, "CASH_ON_DELIVERY");
    assert.equal(order.cashOnDelivery?.expectedKopecks, 12500);
    assert.equal(order.cashOnDelivery?.collectedKopecks, null);
    const later = new Date(Date.now() + 31 * 60_000);
    assert.equal(await releaseExpiredOrder(db, order.id, later), true);
    assert.equal(await releaseExpiredOrder(db, order.id, later), false);
    assert.equal((await db.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).availableQuantity, 1);
    const confirmed = await createOrder(db, { ...request, idempotencyKey: randomUUID() }, "test");
    assert.equal(await confirmOrder(db, confirmed.id), true);
    assert.equal(await confirmOrder(db, confirmed.id), false);
    assert.deepEqual(await releaseExpiredBatch(db, later), { scanned: 0, released: 0 });
    assert.equal((await db.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).availableQuantity, 0);
    await db.productVariant.update({ where: { id: variant.id }, data: { availableQuantity: 8 } });
    const guestRequest = {
      ...request, expectedLocationLabel: `${location.settlement}, ${location.address}`,
      lines: [{ variantId: variant.id, quantity: 1, expectedPriceKopecks: 12500 }],
      guest: { phoneKey: randomUUID(), reservationHours: 24 },
    };
    const guestOrder = await createOrder(db, { ...guestRequest, idempotencyKey: randomUUID() }, "test");
    const tracking = randomUUID().replaceAll("-", "").slice(0, 16);
    assert.equal(await dispatchOrder(db, actor.id, guestOrder.id, tracking), "state");
    assert.equal(await dispatchOrder(db, editor.id, confirmed.id, tracking), "permission");
    assert.deepEqual(await Promise.all([
      dispatchOrder(db, actor.id, confirmed.id, tracking),
      dispatchOrder(db, actor.id, confirmed.id, tracking),
    ]), ["saved", "saved"]);
    assert.equal(await db.manualShipment.count({ where: { orderId: confirmed.id } }), 1);
    assert.equal((await db.cashOnDeliveryRecord.findUniqueOrThrow({ where: { orderId: confirmed.id } })).collectedKopecks, null);
    const day = businessDay(new Date());
    const collection = { orderId: confirmed.id, day, amount: 12000 };
    const payout = { orderId: confirmed.id, day, amount: 5800, deductions: 200, deductionNote: "Комісія перевізника", reference: "TEST-REF-1" };
    assert.equal(await recordPayout(db, actor.id, payout), "state");
    assert.equal(await recordCollection(db, editor.id, collection), "permission");
    assert.equal(await recordCollection(db, actor.id, collection), "saved");
    assert.equal(await recordCollection(db, actor.id, { ...collection, amount: 12500 }), "conflict");
    assert.deepEqual(await Promise.all([
      recordPayout(db, actor.id, payout), recordPayout(db, actor.id, payout),
    ]), ["saved", "saved"]);
    assert.equal(await db.settlement.count({ where: { orderId: confirmed.id } }), 1);
    assert.equal(await recordPayout(db, actor.id, { ...payout, amount: 6200, reference: "TEST-REF-2" }), "amount");
    assert.equal(await recordPayout(db, actor.id, { ...payout, reference: "TEST-REF-2" }), "saved");
    const financial = await db.cashOnDeliveryRecord.findUniqueOrThrow({
      where: { orderId: confirmed.id }, include: { settlements: true },
    });
    assert.deepEqual(codSummary(financial.expectedKopecks, financial.collectedKopecks, financial.settlements),
      { net: 11600, deductions: 400, outstanding: 0, discrepancy: -500 });
    const overview = await loadOwnerMetrics(db);
    assert.equal(overview.orders.SHIPPED, 1);
    assert.equal(overview.financial.orderValue, 25000n);
    assert.equal(overview.financial.collected, 12000n);
    assert.equal(overview.financial.net, 11600n);
    assert.equal(overview.financial.deductions, 400n);
    assert.equal(overview.financial.pending, 0n);
    assert.equal(await cancelBeforeDispatch(db, actor.id, confirmed.id, "Вже відправлено"), "state");
    const shippedLine = await db.orderItem.findFirstOrThrow({ where: { orderId: confirmed.id } });
    const returnInput = { id: randomUUID(), orderId: confirmed.id, reason: "Відмова від посилки",
      lines: [{ itemId: shippedLine.id, quantity: 1 }],
    };
    assert.equal(await openReturn(db, editor.id, returnInput), "permission");
    assert.deepEqual(await Promise.all([openReturn(db, actor.id, returnInput), openReturn(db, actor.id, returnInput)]), ["saved", "saved"]);
    assert.equal(await openReturn(db, actor.id, { ...returnInput, id: randomUUID() }), "quantity");
    const inspection = { id: returnInput.id, orderId: confirmed.id, resalable: { [shippedLine.id]: 1 } };
    const inventoryBefore = (await db.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).availableQuantity;
    assert.deepEqual(await Promise.all([inspectReturn(db, actor.id, inspection), inspectReturn(db, actor.id, inspection)]), ["saved", "saved"]);
    assert.equal((await db.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).availableQuantity, inventoryBefore + 1);
    assert.equal(await inspectReturn(db, actor.id, { ...inspection, resalable: { [shippedLine.id]: 0 } }), "conflict");
    const refund = { caseId: returnInput.id, orderId: confirmed.id, amount: 1000, reference: "TEST-REFUND", day };
    assert.equal(await recordManualRefund(db, editor.id, refund), "permission");
    assert.deepEqual(await Promise.all([recordManualRefund(db, actor.id, refund), recordManualRefund(db, actor.id, refund)]), ["saved", "saved"]);
    assert.equal(await recordManualRefund(db, actor.id, { ...refund, amount: 12000, reference: "TEST-REFUND-2" }), "quantity");
    assert.deepEqual(codSummary(financial.expectedKopecks, financial.collectedKopecks, financial.settlements),
      { net: 11600, deductions: 400, outstanding: 0, discrepancy: -500 });
    const guestRecord = await db.order.findUniqueOrThrow({ where: { id: guestOrder.id } });
    assert.equal(guestRecord.reservationExpiresAt.getTime() - guestRecord.acceptedAt.getTime(), 86_400_000);
    assert.equal(await confirmOrder(db, guestOrder.id), true);
    assert.equal(await dispatchOrder(db, actor.id, guestOrder.id, tracking), "duplicate");
    assert.equal((await db.order.findUniqueOrThrow({ where: { id: guestOrder.id } })).status, "CONFIRMED");
    assert.equal(await cancelBeforeDispatch(db, actor.id, guestOrder.id, "Покупець скасував"), "saved");
    assert.equal(await cancelBeforeDispatch(db, actor.id, guestOrder.id, "Покупець скасував"), "state");
    assert.equal((await db.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).availableQuantity, inventoryBefore + 2);
    const draft = { slug: "about", operation: "draft" as const, title: "Тестова сторінка", body: "Перший текст" };
    assert.equal(await storePageCommand(db, editor.id, draft), "saved");
    const firstDraft = await db.storePage.findUniqueOrThrow({ where: { slug: draft.slug } });
    assert.equal(firstDraft.publishedAt, null);
    assert.equal(await storePageCommand(db, editor.id, { slug: draft.slug, operation: "publish", version: firstDraft.updatedAt.toISOString() }), "permission");
    assert.equal(await storePageCommand(db, actor.id, { slug: draft.slug, operation: "publish", version: firstDraft.updatedAt.toISOString() }), "saved");
    const published = await db.storePage.findUniqueOrThrow({ where: { slug: draft.slug } });
    assert.equal(await storePageCommand(db, editor.id, { ...draft, version: published.updatedAt.toISOString(), body: "Чернетка нового тексту" }), "saved");
    const changed = await db.storePage.findUniqueOrThrow({ where: { slug: draft.slug } });
    assert.equal(changed.publishedBody, "Перший текст");
    assert.equal(await storePageCommand(db, actor.id, { slug: draft.slug, operation: "hide", version: changed.updatedAt.toISOString() }), "saved");
    assert.equal((await db.storePage.findUniqueOrThrow({ where: { slug: draft.slug } })).publishedAt, null);
    const task = { id: randomUUID(), variantId: variant.id, quantity: 4, notes: "", dueDate: null };
    const beforeProduction = (await db.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).availableQuantity;
    assert.equal(await addProductionTask(db, editor.id, task), "permission");
    assert.equal(await addProductionTask(db, actor.id, task), "saved");
    assert.equal(await advanceProduction(db, actor.id, { id: task.id, previous: "QUEUED", next: "READY", accepted: 3 }), "invalid");
    assert.equal(await advanceProduction(db, actor.id, { id: task.id, previous: "QUEUED", next: "IN_PROGRESS", accepted: null }), "saved");
    assert.equal(await advanceProduction(db, actor.id, { id: task.id, previous: "IN_PROGRESS", next: "INSPECTION", accepted: null }), "saved");
    const ready = { id: task.id, previous: "INSPECTION" as const, next: "READY" as const, accepted: 3 };
    assert.deepEqual(await Promise.all([advanceProduction(db, actor.id, ready), advanceProduction(db, actor.id, ready)]), ["saved", "saved"]);
    assert.equal((await db.productVariant.findUniqueOrThrow({ where: { id: variant.id } })).availableQuantity, beforeProduction + 3);
    const today = businessDay(new Date());
    const period = reportPeriod(today, today);
    assert.ok(period);
    const report = await periodReport(db, period);
    assert.equal(report.paid, 11600n);
    assert.equal(report.collected, 12000n);
    assert.equal(report.deducted, 400n);
    assert.equal(report.dispatched, 1n);
    assert.equal(report.inspectedReturns, 1n);
    assert.equal(report.refunded, 1000n);
    const expense = { id: randomUUID(), category: "packaging", amount: 1500, note: "Купівля коробок", day: today };
    assert.equal(await saveExpense(db, editor.id, expense), "permission");
    assert.deepEqual(await Promise.all([saveExpense(db, actor.id, expense), saveExpense(db, actor.id, expense)]), ["saved", "saved"]);
    assert.equal((await periodReport(db, period)).expenses, 1500n);
    assert.equal(await voidExpense(db, actor.id, expense.id, "Помилкове внесення"), "saved");
    assert.equal((await periodReport(db, period)).expenses, 0n);
    for (let i = 0; i < 2; i++) await createOrder(db, { ...guestRequest, idempotencyKey: randomUUID() }, "test");
    await assert.rejects(createOrder(db, { ...guestRequest, idempotencyKey: randomUUID() }, "test"), /Забагато замовлень/);
    const code = randomUUID().slice(0, 8).toUpperCase();
    await db.promoCode.create({ data: { code, fixedKopecks: 2000, usageLimit: 1, endsAt: new Date(Date.now() + 60_000) } });
    const promoted = { ...request, promotion: { code, expectedDiscount: 2000 } };
    const attempts = await Promise.allSettled([1, 2].map(() => createOrder(db, { ...promoted, idempotencyKey: randomUUID() }, "test")));
    const successful = attempts.filter(result => result.status === "fulfilled");
    assert.equal(successful.length, 1);
    const orderWithPromo = await db.order.findUniqueOrThrow({ where: { id: successful[0].value.id }, include: { cashOnDelivery: true } });
    assert.equal(orderWithPromo.discountKopecks, 2000);
    assert.equal(orderWithPromo.cashOnDelivery?.expectedKopecks, 10500);
    assert.equal((await db.promoCode.findUniqueOrThrow({ where: { code } })).used, 1);
    assert.equal(await disableVerifiedBranch(db, editor.id, location.id), false);
    assert.equal(await disableVerifiedBranch(db, actor.id, location.id), true);
    assert.deepEqual(await findVerifiedBranches(db, query), []);
    await assert.rejects(createOrder(db, { ...request, idempotencyKey: randomUUID() }, "test"), /пункт доставки/);
  } finally {
    await db.$disconnect();
  }
});

test("owner activates checkout only with ready data and orders bind to approved documents", async () => {
  const url = process.env.TEST_DATABASE_URL;
  assert.ok(url);
  const db = connectDatabase(url);
  try {
    const owner = await db.adminUser.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "fixture", role: "OWNER" },
    });
    const editor = await db.adminUser.create({
      data: { email: `${randomUUID()}@example.invalid`, passwordHash: "fixture", role: "CONTENT" },
    });
    assert.equal(await changeStoreLaunch(db, editor.id, "enable"), "permission");
    assert.equal(await changeStoreLaunch(db, owner.id, "enable"), "incomplete");
    for (const slug of launchDocumentSlugs) {
      const page = await db.storePage.findUnique({ where: { slug } });
      assert.equal(await storePageCommand(db, owner.id, {
        slug, operation: "draft", title: "Тестовий документ", body: `Погоджена версія документа ${slug}`, version: page?.updatedAt.toISOString(),
      }), "saved");
      const draft = await db.storePage.findUniqueOrThrow({ where: { slug } });
      assert.equal(await storePageCommand(db, owner.id, { slug, operation: "publish", version: draft.updatedAt.toISOString() }), "saved");
    }
    const stock = await db.productVariant.create({ data: {
      sku: randomUUID(), name: "Стандарт", priceKopecks: 12500, availableQuantity: 2,
      costKopecks: 5400, packagingKopecks: 300, packedLengthMm: 180, packedWidthMm: 120, packedHeightMm: 80, packedWeightGrams: 450,
      product: { create: {
        slug: randomUUID(), name: "Тестовий товар", description: "Тест", status: "PUBLISHED",
        category: { create: { slug: randomUUID(), name: "Тестова категорія" } },
      } },
    } });
    const branch = await saveVerifiedBranch(db, owner.id, {
      carrier: "NOVA_POSHTA", providerReference: randomUUID(), settlement: "Тестове місто",
      address: "Тестове відділення", evidence: "Перевірено у тесті",
    });
    assert.ok(branch);
    const ready = await loadStoreLaunch(db);
    assert.ok(ready.ready && ready.version);
    assert.equal(await changeStoreLaunch(db, owner.id, "enable", "obsolete"), "changed");
    assert.equal(await changeStoreLaunch(db, owner.id, "enable", ready.version), "saved");
    assert.equal(await activeOwnerTermsVersion(db), ready.version);
    const snapshot = await db.storePolicyRevision.findUniqueOrThrow({ where: { version: ready.version } });
    const input = {
      idempotencyKey: randomUUID(), firstName: "Тест", lastName: "Клієнт", phone: "0501112345",
      acceptedTermsVersion: ready.version, managedTerms: true, locationId: branch.id,
      lines: [{ variantId: stock.id, quantity: 1, expectedPriceKopecks: 12500 }],
    };
    const order = await createOrder(db, input, ready.version);
    assert.equal((await db.order.findUniqueOrThrow({ where: { id: order.id } })).termsVersion, ready.version);
    await db.productVariant.update({ where: { id: stock.id }, data: { packedWeightGrams: 500 } });
    const line = await db.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    assert.equal(line.packedWeightGrams, 450);
    assert.equal(line.packedLengthMm, 180);
    assert.equal(line.unitCostKopecks, 5400);
    assert.equal(line.packagingKopecks, 300);

    const privacy = await db.storePage.findUniqueOrThrow({ where: { slug: "privacy" } });
    assert.equal(await storePageCommand(db, editor.id, {
      slug: "privacy", operation: "draft", title: "Оновлена політика", body: "Нова версія для тесту", version: privacy.updatedAt.toISOString(),
    }), "saved");
    assert.equal(await activeOwnerTermsVersion(db), ready.version);
    const draft = await db.storePage.findUniqueOrThrow({ where: { slug: "privacy" } });
    assert.equal(await storePageCommand(db, owner.id, { slug: "privacy", operation: "publish", version: draft.updatedAt.toISOString() }), "saved");
    assert.equal(await activeOwnerTermsVersion(db), null);
    await assert.rejects(createOrder(db, { ...input, idempotencyKey: randomUUID() }, ready.version), /оформлення призупинене/i);
    assert.deepEqual((await db.storePolicyRevision.findUniqueOrThrow({ where: { version: ready.version } })).documents, snapshot.documents);
    const updated = await loadStoreLaunch(db);
    assert.ok(updated.version && updated.version !== ready.version);
    assert.equal(await changeStoreLaunch(db, owner.id, "enable", updated.version), "saved");
    assert.equal(await activeOwnerTermsVersion(db), updated.version);
    assert.equal(await changeStoreLaunch(db, owner.id, "pause"), "saved");
    assert.equal(await activeOwnerTermsVersion(db), null);
  } finally {
    await db.$disconnect();
  }
});
