CREATE TABLE "TelegramOrderContact" (
    "chatId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "TelegramOrderContact_pkey" PRIMARY KEY ("chatId")
);

CREATE UNIQUE INDEX "TelegramOrderContact_phone_key" ON "TelegramOrderContact"("phone");
CREATE INDEX "TelegramOrderContact_expiresAt_idx" ON "TelegramOrderContact"("expiresAt");
CREATE INDEX "Order_phone_createdAt_id_idx" ON "Order"("phone", "createdAt", "id");

CREATE TABLE "TelegramShipmentNotice" (
    "orderId" UUID NOT NULL,
    "chatId" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    CONSTRAINT "TelegramShipmentNotice_pkey" PRIMARY KEY ("orderId"),
    CONSTRAINT "TelegramShipmentNotice_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ManualShipment"("orderId") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TelegramShipmentNotice_status_check" CHECK ("status" IN ('QUEUED', 'SENDING', 'SENT', 'FAILED', 'SKIPPED', 'UNKNOWN'))
);

CREATE INDEX "TelegramShipmentNotice_status_nextAttemptAt_idx" ON "TelegramShipmentNotice"("status", "nextAttemptAt");
