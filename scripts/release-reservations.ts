import { getDatabase } from "../src/server/db.ts";
import { releaseExpiredBatch } from "../src/server/orders.ts";

const db = getDatabase();
try {
  if (!db) throw new Error("DATABASE_URL is required.");
  const now = new Date();
  const result = await releaseExpiredBatch(db, now);
  const expired = { where: { expiresAt: { lte: now } } };
  const [checkoutLimits, adminLimits, adminSessions, telegramContacts] = await db.$transaction([
    db.checkoutRateBucket.deleteMany(expired),
    db.adminLoginBucket.deleteMany(expired),
    db.adminSession.deleteMany(expired),
    db.telegramOrderContact.deleteMany(expired),
  ]);
  console.log(JSON.stringify({
    job: "release_expired_reservations", ...result, expiredCheckoutLimits: checkoutLimits.count,
    expiredAdminLimits: adminLimits.count, expiredAdminSessions: adminSessions.count,
    expiredTelegramContacts: telegramContacts.count,
  }));
} catch {
  console.error("Не вдалося завершити очищення прострочених записів.");
  process.exitCode = 1;
} finally {
  await db?.$disconnect();
}
