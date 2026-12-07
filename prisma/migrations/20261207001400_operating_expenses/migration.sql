CREATE TABLE "OperatingExpense" (
    "id" UUID PRIMARY KEY,
    "category" TEXT NOT NULL,
    "amount" INTEGER NOT NULL CHECK ("amount" > 0),
    "note" TEXT NOT NULL,
    "paidAt" TIMESTAMPTZ(3) NOT NULL,
    "voidedAt" TIMESTAMPTZ(3)
);
CREATE INDEX "OperatingExpense_paidAt_id_idx" ON "OperatingExpense"("paidAt", "id");
