import { CatalogView } from "./catalog-view";
import { isCleanSearch, publicMetadata } from "../../server/seo";

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return publicMetadata("Каталог — Vovkun Gypsum Studio", "/catalog", undefined, isCleanSearch(await searchParams));
}

export default async function Catalog({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CatalogView params={await searchParams} />;
}
