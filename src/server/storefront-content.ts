import { cache } from "react";
import { getDatabase } from "./db";
import { stagingDemoEnabled } from "./staging-demo";
import { previewArticles, previewRules, storeBasics } from "../domain/store-content";
import type { StorePageSlug } from "../domain/store-pages";

export const getInformation = cache(async (slug: StorePageSlug) => {
  const published = await getDatabase()?.storePage.findFirst({
    where: { slug, publishedAt: { not: null } }, select: { publishedTitle: true, publishedBody: true },
  });
  if (published?.publishedTitle && published.publishedBody) return { title: published.publishedTitle, body: published.publishedBody };
  if (slug === "privacy" || slug === "public-offer" || slug === "terms-of-use")
    return stagingDemoEnabled() ? previewRules[slug] : null;
  return storeBasics[slug];
});

export async function getLegalPages() {
  const slugs = ["terms-of-use", "public-offer", "privacy"] as const;
  const published = await getDatabase()?.storePage.findMany({
    where: { slug: { in: [...slugs] }, publishedAt: { not: null } },
    select: { slug: true, publishedTitle: true, publishedBody: true },
  }) ?? [];
  const demo = stagingDemoEnabled();
  return slugs.flatMap(slug => {
    const page = published.find(item => item.slug === slug && item.publishedTitle && item.publishedBody);
    const title = page?.publishedTitle ?? (demo ? previewRules[slug].title : null);
    return title ? [{ slug, title }] : [];
  });
}

export const getArticle = cache(async (slug: string) => {
  const published = await getDatabase()?.storePage.findFirst({
    where: { slug, publishedAt: { not: null } }, select: { slug: true, publishedTitle: true, publishedBody: true, publishedAt: true },
  });
  if (published) return published;
  const demo = stagingDemoEnabled() && previewArticles.find(article => article.slug === slug);
  return demo ? { ...demo, publishedAt: null } : null;
});

export async function getArticles(offset: number, limit: number) {
  const published = await getDatabase()?.storePage.findMany({
    where: { slug: { startsWith: "blog/" }, publishedAt: { not: null } },
    orderBy: [{ publishedAt: "desc" }, { slug: "asc" }], skip: offset, take: limit,
    select: { slug: true, publishedTitle: true, publishedBody: true, publishedAt: true },
  }) ?? [];
  if (published.length || offset > 0 || !stagingDemoEnabled()) return published.map(({ publishedBody, ...article }) => ({
    ...article, excerpt: publishedBody?.split("\n\n")[0]?.slice(0, 170) ?? "",
  }));
  return previewArticles.slice(0, limit).map(({ slug, publishedTitle, excerpt }) => ({ slug, publishedTitle, excerpt, publishedAt: null }));
}
