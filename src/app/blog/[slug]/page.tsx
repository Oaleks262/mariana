import Link from "next/link";
import { notFound } from "next/navigation";
import { isArticleSlug } from "../../../domain/store-pages";
import { getDatabase } from "../../../server/db";
import { publicMetadata } from "../../../server/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = isArticleSlug(slug) ? await getDatabase()?.storePage.findFirst({
    where: { slug: `blog/${slug}`, publishedAt: { not: null } }, select: { publishedTitle: true, publishedBody: true },
  }) : null;
  return publicMetadata(`${article?.publishedTitle ?? "Блог"} — Vovkun Gypsum Studio`, `/blog/${encodeURIComponent(slug)}`,
    article?.publishedBody?.slice(0, 160), Boolean(article));
}

export default async function Article({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isArticleSlug(slug)) notFound();
  const article = await getDatabase()?.storePage.findFirst({
    where: { slug: `blog/${slug}`, publishedAt: { not: null } },
    select: { publishedTitle: true, publishedBody: true },
  });
  if (!article?.publishedTitle || !article.publishedBody) notFound();
  return <main className="section shell"><article>
    <Link href="/blog">До блогу</Link>
    <h1>{article.publishedTitle}</h1>
    <div className="store-prose">{article.publishedBody}</div>
  </article></main>;
}
