import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { stagingDemoEnabled } from "./staging-demo.ts";

export function connectDatabase(connectionString: string) {
  const preview = stagingDemoEnabled();
  return new PrismaClient({ adapter: new PrismaPg({
    connectionString, connectionTimeoutMillis: preview ? 20_000 : 5_000,
    ...(preview ? { max: 3 } : {}),
  }) });
}

const shared = globalThis as typeof globalThis & { vovkunDb?: PrismaClient };

export function getDatabase() {
  if (!process.env.DATABASE_URL) return undefined;
  return shared.vovkunDb ??= connectDatabase(process.env.DATABASE_URL);
}
