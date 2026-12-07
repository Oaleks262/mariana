CREATE TABLE "CheckoutRateBucket" (
    "key" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "CheckoutRateBucket_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "CheckoutRateBucket_expiresAt_idx" ON "CheckoutRateBucket"("expiresAt");
