ALTER TABLE "Order" ADD COLUMN "promoCode" TEXT, ADD COLUMN "discountKopecks" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD CONSTRAINT "order_discount_values" CHECK ("discountKopecks" >= 0);

CREATE TABLE "PromoCode" (
    "code" TEXT PRIMARY KEY,
    "fixedKopecks" INTEGER,
    "basisPoints" INTEGER,
    "minimum" INTEGER NOT NULL DEFAULT 0 CHECK ("minimum" >= 0),
    "usageLimit" INTEGER NOT NULL CHECK ("usageLimit" > 0),
    "used" INTEGER NOT NULL DEFAULT 0 CHECK ("used" >= 0 AND "used" <= "usageLimit"),
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "promo_amount" CHECK (
      ("fixedKopecks" IS NOT NULL AND "fixedKopecks" > 0 AND "basisPoints" IS NULL) OR
      ("fixedKopecks" IS NULL AND "basisPoints" IS NOT NULL AND "basisPoints" BETWEEN 1 AND 9900)
    )
);
