import { readFileSync } from "node:fs";
import { hashAdminPassword } from "../src/server/admin-auth.ts";
import { getDatabase } from "../src/server/db.ts";

const db = getDatabase();
try {
  const email = process.argv[2]?.trim().toLowerCase();
  const role = process.argv[3] ?? "OWNER";
  if (!db || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !["OWNER", "CONTENT"].includes(role) || process.stdin.isTTY) {
    throw new Error("Потрібні DATABASE_URL, адреса, роль OWNER або CONTENT та пароль зі stdin.");
  }
  const password = readFileSync(0, "utf8").replace(/\r?\n$/, "");
  const passwordHash = await hashAdminPassword(password);
  await db.adminUser.create({ data: { email, role: role === "OWNER" ? "OWNER" : "CONTENT", passwordHash } });
  console.log("Обліковий запис створено.");
} catch {
  console.error("Обліковий запис не створено. Перевірте введення, підключення та унікальність адреси.");
  process.exitCode = 1;
} finally {
  await db?.$disconnect();
}
