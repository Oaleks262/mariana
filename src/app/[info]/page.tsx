import Link from "next/link";
import { notFound } from "next/navigation";
import { isStorePage } from "../../domain/store-pages";
import { getDatabase } from "../../server/db";
import { publicMetadata } from "../../server/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ info: string }> }) {
  const { info } = await params;
  const page = isStorePage(info) ? await getDatabase()?.storePage.findFirst({
    where: { slug: info, publishedAt: { not: null } }, select: { publishedTitle: true, publishedBody: true },
  }) : null;
  return publicMetadata(`${page?.publishedTitle ?? "Інформація"} — Vovkun Gypsum Studio`, `/${encodeURIComponent(info)}`,
    page?.publishedBody?.slice(0, 160), Boolean(page));
}

export default async function InformationPage({ params }: { params: Promise<{ info: string }> }) {
  const { info } = await params;
  if (!isStorePage(info)) notFound();
  const page = await getDatabase()?.storePage.findFirst({
    where: { slug: info, publishedAt: { not: null } },
    select: { publishedTitle: true, publishedBody: true },
  });
  if (!page?.publishedTitle || !page.publishedBody) notFound();
  return <main className="section shell"><article>
    <h1>{page.publishedTitle}</h1>
    <div className="store-prose">{page.publishedBody}</div>
    <p><Link href="/">На головну</Link></p>
  </article></main>;
}
