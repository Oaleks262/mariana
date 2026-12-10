import { Prisma, type PrismaClient } from "@prisma/client";
import { locationIdValid } from "./delivery-directory.ts";
import { telegramOrderConfig } from "./telegram-order-config.ts";

type DispatchResult = "saved" | "invalid" | "permission" | "state" | "duplicate";

export async function dispatchOrder(db: PrismaClient, actorId: string, orderId: string, input: string): Promise<DispatchResult> {
  const trackingNumber = input.trim().replace(/\s+/g, "").toUpperCase();
  if (!locationIdValid(orderId) || !/^[A-Z0-9]{8,32}$/.test(trackingNumber)) return "invalid";
  try {
    return await db.$transaction<DispatchResult>(async tx => {
      const owner = await tx.adminUser.findFirst({
        where: { id: actorId, enabled: true, role: "OWNER" }, select: { id: true },
      });
      if (!owner) return "permission";
      const updated = await tx.order.updateMany({
        where: { id: orderId, status: "CONFIRMED" }, data: { status: "SHIPPED" },
      });
      if (!updated.count) {
        const previous = await tx.manualShipment.findUnique({ where: { orderId }, select: { trackingNumber: true } });
        return previous?.trackingNumber === trackingNumber ? "saved" : "state";
      }
      const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { carrier: true, phone: true } });
      await tx.manualShipment.create({ data: { orderId, carrier: order.carrier, trackingNumber } });
      if (telegramOrderConfig()) {
        const contact = await tx.telegramOrderContact.findFirst({
          where: { phone: order.phone, expiresAt: { gt: new Date() } }, select: { chatId: true },
        });
        if (contact) await tx.telegramShipmentNotice.create({ data: { orderId, chatId: contact.chatId } });
      }
      await tx.adminAudit.create({
        data: { userId: owner.id, action: "order.dispatch", targetId: orderId, changes: { carrier: order.carrier } },
      });
      return "saved";
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return "duplicate";
    throw error;
  }
}
