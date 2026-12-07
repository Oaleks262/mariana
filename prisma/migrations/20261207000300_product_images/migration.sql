CREATE TABLE "ProductImage" (
    "id" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "alt" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "removedAt" TIMESTAMPTZ(3),
    CONSTRAINT "ProductImage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProductImage_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ProductImage_values" CHECK ("width" BETWEEN 1 AND 1600 AND "height" BETWEEN 1 AND 1600 AND char_length("alt") BETWEEN 1 AND 180)
);

CREATE INDEX "ProductImage_productId_removedAt_position_idx" ON "ProductImage"("productId", "removedAt", "position");
