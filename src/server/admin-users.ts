import { Prisma, type AdminRole, type PrismaClient } from "@prisma/client";
import { locationIdValid } from "../domain/branch-list.ts";
import { hashAdminPassword } from "./admin-auth.ts";

type Result = "saved" | "invalid" | "permission" | "self" | "last-owner" | "duplicate";

export async function addAdminUser(db: PrismaClient, actorId: string, input: {
  email: string; password: string; role: AdminRole;
}): Promise<Result> {
  const email = input.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      input.password.length < 14 || input.password.length > 128 || !["OWNER", "CONTENT"].includes(input.role)) return "invalid";
  const passwordHash = await hashAdminPassword(input.password);
  try {
    return await db.$transaction<Result>(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(643271901::bigint)`;
      const actor = await tx.adminUser.findFirst({ where: { id: actorId, enabled: true, role: "OWNER" }, select: { id: true } });
      if (!actor) return "permission";
      const account = await tx.adminUser.create({ data: { email, passwordHash, role: input.role }, select: { id: true } });
      await tx.adminAudit.create({
        data: { userId: actor.id, targetId: account.id, action: "account.create", changes: { role: input.role } },
      });
      return "saved";
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return "duplicate";
    throw error;
  }
}

export async function setAdminEnabled(db: PrismaClient, actorId: string, targetId: string, enabled: boolean): Promise<Result> {
  if (!locationIdValid(targetId)) return "invalid";
  if (actorId.toLowerCase() === targetId.toLowerCase() && !enabled) return "self";
  return db.$transaction<Result>(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(643271901::bigint)`;
    const actor = await tx.adminUser.findFirst({ where: { id: actorId, enabled: true, role: "OWNER" }, select: { id: true } });
    if (!actor) return "permission";
    const target = await tx.adminUser.findUnique({ where: { id: targetId }, select: { role: true, enabled: true } });
    if (!target) return "invalid";
    if (target.enabled === enabled) return "saved";
    if (!enabled && target.role === "OWNER" && (await tx.adminUser.count({ where: { enabled: true, role: "OWNER" } })) < 2) return "last-owner";
    await tx.adminUser.update({ where: { id: targetId }, data: { enabled } });
    if (!enabled) await tx.adminSession.deleteMany({ where: { userId: targetId } });
    await tx.adminAudit.create({
      data: { userId: actor.id, targetId, action: enabled ? "account.enable" : "account.disable", changes: {} },
    });
    return "saved";
  });
}
