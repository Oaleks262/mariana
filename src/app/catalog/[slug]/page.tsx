import { permanentRedirect } from "next/navigation";
import { getCategories, getProduct } from "../../../server/catalog";
import { CatalogView } from "../catalog-view";
import { isCleanSearch, publicMetadata } from "../../../server/seo";

export async function generateMetadata({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const category = (await getCategories()).find(item => item.slug === slug);
  return publicMetadata(`${category?.name ?? "Каталог"} — Vovkun Gypsum Studio`, `/catalog/${encodeURIComponent(slug)}`,
    undefined, Boolean(category) && isCleanSearch(await searchParams));
}

export default async function Category({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  if (!(await getCategories()).some(category => category.slug === slug) && await getProduct(slug)) {
    permanentRedirect(`/product/${slug}`);
  }
  return <CatalogView params={await searchParams} categorySlug={slug} />;
}
