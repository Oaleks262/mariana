import Link from "next/link";
import { notFound } from "next/navigation";
import { isArticleSlug } from "../../../domain/store-pages";
import { getArticle } from "../../../server/storefront-content";
import { publicMetadata } from "../../../server/seo";
import { StoreFooter, StoreHeader } from "../../store-header";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = isArticleSlug(slug) ? await getArticle(`blog/${slug}`) : null;
  return publicMetadata(`${article?.publishedTitle ?? "Блог"} — Vovkun Gypsum Studio`, `/blog/${encodeURIComponent(slug)}`,
    article?.publishedBody?.slice(0, 160), Boolean(article?.publishedAt));
}

export default async function Article({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isArticleSlug(slug)) notFound();
  const article = await getArticle(`blog/${slug}`);
  if (!article?.publishedTitle || !article.publishedBody) notFound();
  return <><StoreHeader /><main className="section shell reading-page"><article>
    <p><Link href="/blog">До блогу</Link></p>
    <h1>{article.publishedTitle}</h1>
    <div className="store-prose">{article.publishedBody}</div>
    <Link href="/catalog">Переглянути каталог</Link>
  </article></main><StoreFooter /></>;
}
