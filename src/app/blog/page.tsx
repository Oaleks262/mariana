import Link from "next/link";
import { getArticles } from "../../server/storefront-content";
import { publicMetadata } from "../../server/seo";
import { StoreFooter, StoreHeader } from "../store-header";

export const dynamic = "force-dynamic";
const size = 20;

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page } = await searchParams;
  const articles = await getArticles(0, 1);
  return publicMetadata("Блог — Vovkun Gypsum Studio", "/blog", undefined, articles.some(article => article.publishedAt) && (!page || page === "1"));
}

export default async function Blog({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page: rawPage } = await searchParams;
  const page = typeof rawPage === "string" && /^\d{1,4}$/.test(rawPage) ? Math.max(1, Number(rawPage)) : 1;
  const articles = await getArticles((page - 1) * size, size + 1);
  const dates = new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium", timeZone: "Europe/Kyiv" });
  return <><StoreHeader /><main className="section shell">
    <h1>Блог майстерні</h1>
    <p className="intro">Ідеї для подарунків, поради з догляду та розфарбовування.</p>
    {!articles.length && <p>На цій сторінці немає опублікованих статей.</p>}
    <div className="editorial-cards">{articles.slice(0, size).map(article => <article key={article.slug}>
      <h2><Link href={`/${article.slug}`}>{article.publishedTitle}</Link></h2>
      {article.excerpt && <p>{article.excerpt}</p>}
      {article.publishedAt && <time dateTime={article.publishedAt.toISOString()}>{dates.format(article.publishedAt)}</time>}
    </article>)}</div>
    <nav aria-label="Сторінки блогу">
      {page > 1 && <Link href={`/blog?page=${page - 1}`}>Попередня</Link>}
      {articles.length > size && <Link href={`/blog?page=${page + 1}`}>Наступна</Link>}
    </nav>
  </main><StoreFooter /></>;
}
