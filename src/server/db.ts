import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

export function connectDatabase(connectionString: string) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 5_000 }) });
}

const shared = globalThis as typeof globalThis & { vovkunDb?: PrismaClient };

export function getDatabase() {
  if (!process.env.DATABASE_URL) return undefined;
  return shared.vovkunDb ??= connectDatabase(process.env.DATABASE_URL);
}
