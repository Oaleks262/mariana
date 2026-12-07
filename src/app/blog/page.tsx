import Link from "next/link";
import { getDatabase } from "../../server/db";
import { publicMetadata } from "../../server/seo";

export const dynamic = "force-dynamic";
const size = 20;

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page } = await searchParams;
  const available = await getDatabase()?.storePage.findFirst({
    where: { slug: { startsWith: "blog/" }, publishedAt: { not: null } }, select: { slug: true },
  });
  return publicMetadata("Блог — Vovkun Gypsum Studio", "/blog", undefined, Boolean(available) && (!page || page === "1"));
}

export default async function Blog({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page: rawPage } = await searchParams;
  const page = typeof rawPage === "string" && /^\d{1,4}$/.test(rawPage) ? Math.max(1, Number(rawPage)) : 1;
  const articles = await getDatabase()?.storePage.findMany({
    where: { slug: { startsWith: "blog/" }, publishedAt: { not: null } },
    orderBy: [{ publishedAt: "desc" }, { slug: "asc" }], skip: (page - 1) * size, take: size + 1,
    select: { slug: true, publishedTitle: true, publishedAt: true },
  }) ?? [];
  const dates = new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium", timeZone: "Europe/Kyiv" });
  return <main className="section shell">
    <Link href="/">На головну</Link><h1>Блог майстерні</h1>
    {!articles.length && <p>На цій сторінці немає опублікованих статей.</p>}
    {articles.slice(0, size).map(article => <article className="order-line" key={article.slug}>
      <h2><Link href={`/${article.slug}`}>{article.publishedTitle}</Link></h2>
      {article.publishedAt && <time dateTime={article.publishedAt.toISOString()}>{dates.format(article.publishedAt)}</time>}
    </article>)}
    <nav aria-label="Сторінки блогу">
      {page > 1 && <Link href={`/blog?page=${page - 1}`}>Попередня</Link>}
      {articles.length > size && <Link href={`/blog?page=${page + 1}`}>Наступна</Link>}
    </nav>
  </main>;
}
