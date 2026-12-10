import type { MetadataRoute } from "next";
import { getDatabase } from "../server/db";
import { publicSiteOrigin } from "../server/seo";
import { isContentKey } from "../domain/store-pages";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = publicSiteOrigin();
  const db = getDatabase();
  if (!origin || !db) return [];
  const [products, categories, pages] = await Promise.all([
    db.product.findMany({
      where: { NOT: { slug: { startsWith: "demo-vovkun-" } }, status: "PUBLISHED", variants: { some: { active: true } } },
      orderBy: { slug: "asc" }, take: 30_000, select: { slug: true },
    }),
    db.category.findMany({
      where: { products: { some: { NOT: { slug: { startsWith: "demo-vovkun-" } }, status: "PUBLISHED", variants: { some: { active: true } } } } },
      orderBy: { slug: "asc" }, take: 5_000, select: { slug: true },
    }),
    db.storePage.findMany({
      where: { publishedAt: { not: null } }, orderBy: { slug: "asc" }, take: 5_000,
      select: { slug: true, publishedAt: true },
    }),
  ]);
  const url = (path: string) => new URL(path, origin).href;
  return [
    { url: url("/") }, { url: url("/catalog") },
    ...(pages.some(page => page.slug.startsWith("blog/")) ? [{ url: url("/blog") }] : []),
    ...products.map(item => ({ url: url(`/product/${encodeURIComponent(item.slug)}`) })),
    ...categories.map(item => ({ url: url(`/catalog/${encodeURIComponent(item.slug)}`) })),
    ...pages.filter(item => item.slug !== "home" && isContentKey(item.slug)).map(item => ({ url: url(`/${item.slug}`), lastModified: item.publishedAt ?? undefined })),
  ];
}
