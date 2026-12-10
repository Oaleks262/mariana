CREATE TABLE "StorePolicyRevision" (
    "version" TEXT NOT NULL,
    "documents" JSONB NOT NULL,
    "approvedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StorePolicyRevision_pkey" PRIMARY KEY ("version")
);

CREATE TABLE "StoreLaunch" (
    "id" TEXT NOT NULL,
    "checkoutEnabled" BOOLEAN NOT NULL DEFAULT false,
    "policyVersion" TEXT,
    CONSTRAINT "StoreLaunch_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StoreLaunch_main_id_check" CHECK ("id" = 'main'),
    CONSTRAINT "StoreLaunch_enabled_policy_check" CHECK (NOT "checkoutEnabled" OR "policyVersion" IS NOT NULL),
    CONSTRAINT "StoreLaunch_policyVersion_fkey" FOREIGN KEY ("policyVersion") REFERENCES "StorePolicyRevision"("version") ON DELETE RESTRICT ON UPDATE CASCADE
);
