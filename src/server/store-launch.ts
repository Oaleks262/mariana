import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";

export const launchDocumentSlugs = ["contacts", "delivery-payment", "returns", "terms-of-use", "privacy", "public-offer"] as const;
const launchId = "main";
const lockId = "store-launch";
type LaunchReader = Pick<Prisma.TransactionClient, "storeLaunch" | "storePage" | "product" | "productVariant" | "shippingLocation">;

export function lockStoreLaunch(tx: Prisma.TransactionClient, shared = false) {
  return shared
    ? tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${lockId}, 23))`
    : tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockId}, 23))`;
}

async function launchDocuments(db: LaunchReader) {
  const pages = await db.storePage.findMany({
    where: { slug: { in: [...launchDocumentSlugs] }, publishedAt: { not: null } },
    select: { slug: true, publishedTitle: true, publishedBody: true }, orderBy: { slug: "asc" },
  });
  const documents = pages.flatMap(page => page.publishedTitle?.trim() && page.publishedBody?.trim()
    ? [{ slug: page.slug, title: page.publishedTitle, body: page.publishedBody }] : []);
  const missing = launchDocumentSlugs.filter(slug => !documents.some(document => document.slug === slug));
  const version = missing.length ? null : `cms:${createHash("sha256").update(JSON.stringify(documents)).digest("hex")}`;
  return { documents, missing, version };
}

export async function activeOwnerTermsVersion(db: LaunchReader) {
  const launch = await db.storeLaunch.findUnique({ where: { id: launchId } });
  if (!launch?.checkoutEnabled || !launch.policyVersion) return null;
  const { version } = await launchDocuments(db);
  return launch.policyVersion === version ? version : null;
}

export async function loadStoreLaunch(db: LaunchReader) {
  const [launch, policies, products, locations, unpackedVariants] = await Promise.all([
    db.storeLaunch.findUnique({ where: { id: launchId } }),
    launchDocuments(db),
    db.product.count({
      where: {
        status: "PUBLISHED", NOT: { slug: { startsWith: "demo-vovkun-" } },
        variants: { some: { active: true, priceKopecks: { gt: 0 }, availableQuantity: { gt: 0 } } },
      },
    }),
    db.shippingLocation.groupBy({
      by: ["carrier"], where: { enabled: true, cashOnDelivery: true, verifiedById: { not: null }, verifiedUntil: { gt: new Date() } },
      _count: { _all: true },
    }),
    db.productVariant.count({
      where: {
        active: true, availableQuantity: { gt: 0 }, packedWeightGrams: null,
        product: { status: "PUBLISHED", NOT: { slug: { startsWith: "demo-vovkun-" } } },
      },
    }),
  ]);
  return {
    launch, ...policies, products, locations, unpackedVariants,
    ready: Boolean(policies.version && products && locations.length),
    active: Boolean(launch?.checkoutEnabled && policies.version && launch.policyVersion === policies.version),
  };
}

export async function changeStoreLaunch(db: PrismaClient, actorId: string, operation: "enable" | "pause", expectedVersion?: string) {
  return db.$transaction(async tx => {
    await lockStoreLaunch(tx);
    const actor = await tx.adminUser.findFirst({ where: { id: actorId, enabled: true, role: "OWNER" }, select: { id: true } });
    if (!actor) return "permission";
    const current = await loadStoreLaunch(tx);
    const enabled = operation === "enable";
    if (enabled && (!current.ready || !current.version)) return "incomplete";
    if (enabled && expectedVersion !== current.version) return "changed";
    const policyVersion = enabled ? current.version : current.launch?.policyVersion;
    if (enabled && current.version) {
      await tx.storePolicyRevision.upsert({
        where: { version: current.version },
        create: { version: current.version, documents: current.documents },
        update: {},
      });
    }
    await tx.storeLaunch.upsert({
      where: { id: launchId },
      create: { id: launchId, checkoutEnabled: enabled, policyVersion },
      update: { checkoutEnabled: enabled, policyVersion },
    });
    await tx.adminAudit.create({
      data: { userId: actor.id, action: `checkout.${operation}`, targetId: launchId, changes: { policyVersion: policyVersion ?? null } },
    });
    return "saved";
  });
}
