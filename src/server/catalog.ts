import { Prisma } from "@prisma/client";
import { products } from "../domain/catalog.ts";

import { getDatabase } from "./db.ts";
import { stagingDemoEnabled } from "./staging-demo.ts";

const database = getDatabase();
const realProductsOnly = (): Prisma.ProductWhereInput => stagingDemoEnabled() ? {} : { NOT: { slug: { startsWith: "demo-vovkun-" } } };

export const previewCatalog = !database && process.env.NODE_ENV !== "production" && process.env.STORE_PREVIEW === "1";

const demoCategories = [
  { name: "Гіпсові фігурки", slug: "hipsovi-fihurky" },
  { name: "Декор", slug: "dekor" },
  { name: "Подарунки", slug: "podarunky" },
];

const examples = products.map(product => ({
  ...product,
  categorySlug: demoCategories.find(category => category.name === product.category)!.slug,
}));

export async function getCategories() {
  if (!database) return previewCatalog ? demoCategories.map(category => ({ ...category, cover: null })) : [];
  const published = { ...realProductsOnly(), status: "PUBLISHED" as const, variants: { some: { active: true } } };
  const categories = await database.category.findMany({
    where: { products: { some: published } },
    orderBy: { name: "asc" },
    select: { slug: true, name: true, products: {
      where: { ...published, images: { some: { removedAt: null } } },
      orderBy: { createdAt: "desc" }, take: 1, select: { images: {
        where: { removedAt: null }, orderBy: [{ position: "asc" }, { id: "asc" }], take: 1, select: { id: true, alt: true },
      } },
    } },
  });
  return categories.map(({ products: categoryProducts, ...category }) => ({ ...category, cover: categoryProducts[0]?.images[0] ?? null }));
}

export const PAGE_SIZE = 24;
type Sort = "price-asc" | "price-desc" | "";
type Cover = { id: string; alt: string };
type Card = { slug: string; name: string; category: string; categorySlug: string; kopecks: number; cover: Cover | null };
type Filters = { query: string; category: string; sort: Sort; page: number };

export async function listProducts({ query, category, sort, page }: Filters, pageSize = PAGE_SIZE) {
  if (!database) {
    const matches = (previewCatalog ? examples : []).filter(product =>
      (!category || category === product.categorySlug) &&
      product.name.toLocaleLowerCase("uk").includes(query.toLocaleLowerCase("uk"))
    );
    if (sort) matches.sort((a, b) => sort === "price-asc" ? a.kopecks - b.kopecks : b.kopecks - a.kopecks);
    return { cards: matches.slice((page - 1) * pageSize, page * pageSize).map(item => ({ ...item, cover: null })), total: matches.length };
  }
  const categoryClause = category ? Prisma.sql`AND c.slug = ${category}` : Prisma.empty;
  const stagingClause = stagingDemoEnabled() ? Prisma.empty : Prisma.sql`AND p.slug NOT LIKE 'demo-vovkun-%'`;
  const needle = query.toLocaleLowerCase("uk");
  const searchClause = query ? Prisma.sql`AND (
    strpos(lower(p.name COLLATE "und-x-icu"), ${needle}) > 0 OR strpos(lower(p.description COLLATE "und-x-icu"), ${needle}) > 0
    OR strpos(lower(c.name COLLATE "und-x-icu"), ${needle}) > 0 OR EXISTS (
      SELECT 1 FROM "ProductVariant" s
      WHERE s."productId" = p.id AND s.active AND strpos(lower(s.sku COLLATE "und-x-icu"), ${needle}) > 0
    )
  )` : Prisma.empty;
  const from = Prisma.sql`FROM "Product" p JOIN "Category" c ON c.id = p."categoryId"
    JOIN LATERAL (
      SELECT min(v."priceKopecks") AS price FROM "ProductVariant" v WHERE v."productId" = p.id AND v.active
    ) prices ON prices.price IS NOT NULL
    WHERE p.status = 'PUBLISHED' ${stagingClause} ${categoryClause} ${searchClause}`;
  const order = sort === "price-asc" ? Prisma.sql`f.kopecks ASC`
    : sort === "price-desc" ? Prisma.sql`f.kopecks DESC` : Prisma.sql`f."createdAt" DESC`;
  const [result] = await database.$queryRaw<{ cards: Card[]; total: bigint }[]>`
    WITH matching AS (
      SELECT p.id, p.slug, p.name, p."createdAt", c.name AS category, c.slug AS "categorySlug", prices.price AS kopecks
      ${from}
    ), page AS (
      SELECT f.slug, f.name, f.category, f."categorySlug", f.kopecks,
        (SELECT json_build_object('id', image.id, 'alt', image.alt)
          FROM "ProductImage" image WHERE image."productId" = f.id AND image."removedAt" IS NULL
          ORDER BY image.position, image.id LIMIT 1) AS cover,
        row_number() OVER (ORDER BY ${order}, f.slug) AS rank
      FROM matching f ORDER BY ${order}, f.slug LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
    )
    SELECT (SELECT count(*) FROM matching) AS total,
      COALESCE((SELECT jsonb_agg(to_jsonb(page) - 'rank' ORDER BY rank) FROM page), '[]'::jsonb) AS cards
  `;
  return { cards: result.cards, total: Number(result.total) };
}

export async function getProduct(slug: string) {
  if (!database) {
    const demo = previewCatalog && examples.find(item => item.slug === slug);
    return demo ? {
      ...demo, category: { name: demo.category, slug: demo.categorySlug }, description: "",
      images: [],
      variants: [{ id: demo.slug, sku: null, name: "Стандарт", priceKopecks: demo.kopecks, availableQuantity: 20 }],
    } : null;
  }
  return database.product.findFirst({
    where: { ...realProductsOnly(), slug, status: "PUBLISHED", variants: { some: { active: true } } },
    select: {
      slug: true, name: true, description: true, category: { select: { name: true, slug: true } },
      images: {
        where: { removedAt: null }, orderBy: [{ position: "asc" }, { id: "asc" }],
        select: { id: true, alt: true, width: true, height: true },
      },
      variants: {
        where: { active: true },
        orderBy: [{ priceKopecks: "asc" }, { sku: "asc" }],
        select: { id: true, sku: true, name: true, priceKopecks: true, availableQuantity: true },
      },
    },
  });
}

export async function getCartProducts(ids: string[]) {
  if (!ids.length) return [];
  if (!database) return (previewCatalog ? examples : []).filter(item => ids.includes(item.slug))
    .map(item => ({ ...item, id: item.slug, variant: null, availableQuantity: 20, cover: null }));
  const uuids = ids.filter(id => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id));
  const variants = await database.productVariant.findMany({
    where: { id: { in: uuids }, active: true, product: { ...realProductsOnly(), status: "PUBLISHED" } },
    select: { id: true, name: true, priceKopecks: true, availableQuantity: true, product: { select: { slug: true, name: true, images: {
      where: { removedAt: null }, orderBy: [{ position: "asc" }, { id: "asc" }], take: 1, select: { id: true, alt: true },
    } } } },
    orderBy: { id: "asc" },
  });
  return variants.map(({ id, product, name, priceKopecks, availableQuantity }) =>
    ({ slug: product.slug, name: product.name, id, variant: name, kopecks: priceKopecks, availableQuantity, cover: product.images[0] ?? null }));
}

export async function getWishlistProducts(slugs: string[]) {
  if (!slugs.length) return [];
  if (!database) return (previewCatalog ? examples : []).filter(item => slugs.includes(item.slug))
    .map(item => ({ ...item, available: true }));
  const records = await database.product.findMany({
    where: { ...realProductsOnly(), slug: { in: slugs }, status: "PUBLISHED", variants: { some: { active: true } } },
    select: { slug: true, name: true, variants: {
      where: { active: true }, select: { priceKopecks: true, availableQuantity: true },
    } },
  });
  return records.map(({ variants, ...product }) => ({
    ...product,
    kopecks: variants.reduce((min, variant) => Math.min(min, variant.priceKopecks), Infinity),
    available: variants.some(variant => variant.availableQuantity > 0),
  }));
}
