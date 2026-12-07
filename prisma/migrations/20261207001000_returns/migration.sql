CREATE TABLE "ReturnCase" (
    "id" UUID NOT NULL PRIMARY KEY,
    "orderId" UUID NOT NULL REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inspectedAt" TIMESTAMPTZ(3),
    CONSTRAINT "return_case_reason" CHECK (char_length("reason") BETWEEN 3 AND 500)
);
CREATE INDEX "ReturnCase_orderId_createdAt_idx" ON "ReturnCase"("orderId", "createdAt");

CREATE TABLE "ReturnLine" (
    "caseId" UUID NOT NULL REFERENCES "ReturnCase"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "orderItemId" UUID NOT NULL REFERENCES "OrderItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "quantity" INTEGER NOT NULL,
    "resalable" INTEGER,
    PRIMARY KEY ("caseId", "orderItemId"),
    CONSTRAINT "return_line_quantities" CHECK ("quantity" BETWEEN 1 AND 20 AND "resalable" BETWEEN 0 AND "quantity")
);
CREATE INDEX "ReturnLine_orderItemId_idx" ON "ReturnLine"("orderItemId");
