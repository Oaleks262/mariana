ALTER TABLE "ProductVariant"
    ADD COLUMN "packedLengthMm" INTEGER,
    ADD COLUMN "packedWidthMm" INTEGER,
    ADD COLUMN "packedHeightMm" INTEGER,
    ADD COLUMN "packedWeightGrams" INTEGER,
    ADD CONSTRAINT "ProductVariant_package_check" CHECK (
      num_nonnulls("packedLengthMm", "packedWidthMm", "packedHeightMm", "packedWeightGrams") = 0 OR
      (num_nonnulls("packedLengthMm", "packedWidthMm", "packedHeightMm", "packedWeightGrams") = 4
        AND "packedLengthMm" BETWEEN 1 AND 10000 AND "packedWidthMm" BETWEEN 1 AND 10000
        AND "packedHeightMm" BETWEEN 1 AND 10000 AND "packedWeightGrams" BETWEEN 1 AND 1000000)
    );

ALTER TABLE "OrderItem"
    ADD COLUMN "packedLengthMm" INTEGER,
    ADD COLUMN "packedWidthMm" INTEGER,
    ADD COLUMN "packedHeightMm" INTEGER,
    ADD COLUMN "packedWeightGrams" INTEGER;
