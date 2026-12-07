import { Prisma } from "@prisma/client";
import { products } from "../domain/catalog.ts";

import { getDatabase } from "./db.ts";

const database = getDatabase();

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
  if (!database) return previewCatalog ? demoCategories : [];
  return database.category.findMany({
    where: { products: { some: { status: "PUBLISHED", variants: { some: { active: true } } } } },
    orderBy: { name: "asc" },
    select: { slug: true, name: true },
  });
}

export const PAGE_SIZE = 24;
type Sort = "price-asc" | "price-desc" | "";
type Cover = { id: string; alt: string };
type Card = { slug: string; name: string; category: string; categorySlug: string; kopecks: number; cover: Cover | null };
type Filters = { query: string; category: string; sort: Sort; page: number };

export async function listProducts({ query, category, sort, page }: Filters) {
  if (!database) {
    const matches = (previewCatalog ? examples : []).filter(product =>
      (!category || category === product.categorySlug) &&
      product.name.toLocaleLowerCase("uk").includes(query.toLocaleLowerCase("uk"))
    );
    if (sort) matches.sort((a, b) => sort === "price-asc" ? a.kopecks - b.kopecks : b.kopecks - a.kopecks);
    return { cards: matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(item => ({ ...item, cover: null })), total: matches.length };
  }
  const categoryClause = category ? Prisma.sql`AND c.slug = ${category}` : Prisma.empty;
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
    WHERE p.status = 'PUBLISHED' ${categoryClause} ${searchClause}`;
  const order = sort === "price-asc" ? Prisma.sql`prices.price ASC`
    : sort === "price-desc" ? Prisma.sql`prices.price DESC` : Prisma.sql`p."createdAt" DESC`;
  const [cards, counts] = await database.$transaction([
    database.$queryRaw<Card[]>`
      SELECT p.slug, p.name, c.name AS category, c.slug AS "categorySlug", prices.price AS kopecks,
        (SELECT json_build_object('id', image.id, 'alt', image.alt)
          FROM "ProductImage" image WHERE image."productId" = p.id AND image."removedAt" IS NULL
          ORDER BY image.position, image.id LIMIT 1) AS cover
      ${from} ORDER BY ${order}, p.slug LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}
    `,
    database.$queryRaw<{ count: bigint }[]>`SELECT count(*) AS count ${from}`,
  ], { isolationLevel: "RepeatableRead" });
  return { cards, total: Number(counts[0].count) };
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
    where: { slug, status: "PUBLISHED", variants: { some: { active: true } } },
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
    .map(item => ({ ...item, id: item.slug, variant: null, availableQuantity: 20 }));
  const uuids = ids.filter(id => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id));
  const variants = await database.productVariant.findMany({
    where: { id: { in: uuids }, active: true, product: { status: "PUBLISHED" } },
    select: { id: true, name: true, priceKopecks: true, availableQuantity: true, product: { select: { slug: true, name: true } } },
    orderBy: { id: "asc" },
  });
  return variants.map(({ id, product, name, priceKopecks, availableQuantity }) =>
    ({ ...product, id, variant: name, kopecks: priceKopecks, availableQuantity }));
}

export async function getWishlistProducts(slugs: string[]) {
  if (!slugs.length) return [];
  if (!database) return (previewCatalog ? examples : []).filter(item => slugs.includes(item.slug))
    .map(item => ({ ...item, available: true }));
  const records = await database.product.findMany({
    where: { slug: { in: slugs }, status: "PUBLISHED", variants: { some: { active: true } } },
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
