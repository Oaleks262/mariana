CREATE TABLE "StoreInquiry" (
    "id" UUID PRIMARY KEY,
    "kind" TEXT NOT NULL CHECK ("kind" IN ('CUSTOM', 'WHOLESALE')),
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "consentVersion" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMPTZ(3)
);
CREATE INDEX "StoreInquiry_closedAt_createdAt_idx" ON "StoreInquiry"("closedAt", "createdAt");
