import { CatalogView } from "../catalog/catalog-view";

export default async function Search({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <CatalogView params={await searchParams} searchPage />;
}
