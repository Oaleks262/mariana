CREATE TABLE "StorePage" (
    "slug" TEXT NOT NULL PRIMARY KEY,
    "draftTitle" TEXT NOT NULL,
    "draftBody" TEXT NOT NULL,
    "publishedTitle" TEXT,
    "publishedBody" TEXT,
    "publishedAt" TIMESTAMPTZ(3),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "store_page_publication" CHECK (
      ("publishedAt" IS NULL AND "publishedTitle" IS NULL AND "publishedBody" IS NULL) OR
      ("publishedAt" IS NOT NULL AND "publishedTitle" IS NOT NULL AND "publishedBody" IS NOT NULL)
    )
);
