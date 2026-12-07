ALTER TABLE "Settlement"
    ADD COLUMN "deductedKopecks" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "deductionNote" TEXT,
    ADD CONSTRAINT "settlement_deductions" CHECK (
        "deductedKopecks" >= 0 AND
        ("deductedKopecks" = 0 OR ("deductionNote" IS NOT NULL AND char_length("deductionNote") BETWEEN 3 AND 240))
    );
