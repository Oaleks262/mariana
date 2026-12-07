CREATE TABLE "ManualRefund" (
    "id" UUID NOT NULL PRIMARY KEY,
    "caseId" UUID NOT NULL REFERENCES "ReturnCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "reference" TEXT NOT NULL,
    "amount" INTEGER NOT NULL CHECK ("amount" > 0),
    "refundedAt" TIMESTAMPTZ(3) NOT NULL
);
CREATE UNIQUE INDEX "ManualRefund_caseId_reference_key" ON "ManualRefund"("caseId", "reference");
CREATE INDEX "ManualRefund_refundedAt_idx" ON "ManualRefund"("refundedAt");
