CREATE TYPE "ProductionStatus" AS ENUM ('QUEUED', 'IN_PROGRESS', 'CURING', 'INSPECTION', 'READY', 'CANCELLED');

CREATE TABLE "ProductionTask" (
    "id" UUID NOT NULL PRIMARY KEY,
    "variantId" UUID NOT NULL REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "quantity" INTEGER NOT NULL,
    "accepted" INTEGER,
    "status" "ProductionStatus" NOT NULL DEFAULT 'QUEUED',
    "notes" TEXT NOT NULL,
    "dueDate" DATE,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "production_quantities" CHECK (
      "quantity" BETWEEN 1 AND 10000 AND
      (("status" = 'READY' AND "accepted" IS NOT NULL AND "accepted" BETWEEN 0 AND "quantity") OR
       ("status" <> 'READY' AND "accepted" IS NULL))
    )
);

CREATE INDEX "ProductionTask_status_dueDate_createdAt_idx" ON "ProductionTask"("status", "dueDate", "createdAt");
