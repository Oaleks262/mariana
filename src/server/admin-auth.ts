import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { PrismaClient } from "@prisma/client";

const derive = promisify(scrypt);
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const unknownHash = `${"0".repeat(32)}:${"0".repeat(128)}`;
export const adminSessionSeconds = 8 * 60 * 60;
const rateWindow = 15 * 60 * 1000;

export async function hashAdminPassword(password: string) {
  if (password.length < 14 || password.length > 128) {
    throw new Error("Пароль має містити від 14 до 128 символів.");
  }
  const salt = randomBytes(16).toString("hex");
  const hash = await derive(password, salt, 64) as Buffer;
  return `${salt}:${hash.toString("hex")}`;
}

async function matches(password: string, stored: string) {
  if (!/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored)) return false;
  const [salt, hex] = stored.split(":");
  const hash = await derive(password, salt, 64) as Buffer;
  return timingSafeEqual(hash, Buffer.from(hex, "hex"));
}

export async function signInAdmin(db: PrismaClient, emailInput: string, password: string, now = new Date()) {
  const email = emailInput.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !password || password.length > 128) return null;
  const window = Math.floor(now.getTime() / rateWindow);
  const expiresAt = new Date((window + 1) * rateWindow);
  const admitted = await db.$transaction(async tx => {
    // A shared cap bounds expensive password derivations even when the username changes.
    const consume = (key: string, limit: number) => tx.$queryRaw<{ attempts: number }[]>`
      INSERT INTO "AdminLoginBucket" ("key", "attempts", "expiresAt")
      VALUES (${key}, 1, ${expiresAt})
      ON CONFLICT ("key") DO UPDATE SET "attempts" = "AdminLoginBucket"."attempts" + 1
      WHERE "AdminLoginBucket"."attempts" < ${limit} RETURNING "attempts"
    `;
    if (!(await consume(`all:${window}`, 60)).length) return false;
    return (await consume(`account:${window}:${sha(email)}`, 8)).length === 1;
  });
  if (!admitted) return null;

  const user = await db.adminUser.findUnique({ where: { email } });
  if (!await matches(password, user?.passwordHash ?? unknownHash) || !user?.enabled) return null;
  const token = randomBytes(32).toString("base64url");
  await db.adminSession.create({
    data: { tokenHash: sha(token), userId: user.id, expiresAt: new Date(now.getTime() + adminSessionSeconds * 1000) },
  });
  return token;
}

export async function adminForToken(db: PrismaClient, token: string | undefined, now = new Date()) {
  if (!token || !/^[\w-]{43}$/.test(token)) return null;
  const session = await db.adminSession.findFirst({
    where: { tokenHash: sha(token), expiresAt: { gt: now }, user: { enabled: true } },
    select: { user: { select: { id: true, role: true } } },
  });
  return session?.user ?? null;
}

export async function revokeAdminToken(db: PrismaClient, token: string) {
  await db.adminSession.deleteMany({ where: { tokenHash: sha(token) } });
}
