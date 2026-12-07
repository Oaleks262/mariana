import Link from "next/link";
import Image from "next/image";
import { money } from "../../domain/catalog";
import { getCategories, listProducts, PAGE_SIZE, previewCatalog } from "../../server/catalog";
import { notFound } from "next/navigation";


export async function CatalogView({ params, categorySlug, searchPage = false }: {
  params: Record<string, string | string[] | undefined>;
  categorySlug?: string;
  searchPage?: boolean;
}) {
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const category = categorySlug ?? (typeof params.category === "string" ? params.category : "");
  const sort = params.sort === "price-asc" || params.sort === "price-desc" ? params.sort : "";
  const page = typeof params.page === "string" && /^\d{1,4}$/.test(params.page) ? Math.max(1, Number(params.page)) : 1;
  const categories = await getCategories();
  const selected = categories.find(item => item.slug === category);
  if (categorySlug && !selected) notFound();
  const { cards: results, total } = searchPage && !query
    ? { cards: [], total: 0 }
    : await listProducts({ query, category, sort, page });
  const base = categorySlug ? `/catalog/${categorySlug}` : searchPage ? "/search" : "/catalog";
  const pageLink = (number: number) => `${base}?${new URLSearchParams({ q: query, category, sort, page: String(number) })}`;

  return <main className="section shell">
    <nav aria-label="Навігація магазину"><Link href="/">Головна</Link><Link href="/cart">Кошик</Link></nav>
    <h1>{searchPage ? "Пошук" : selected?.name ?? "Каталог"}</h1>{previewCatalog && <p>Демонстраційні товари й ціни.</p>}
    <nav aria-label="Категорії">{categories.map(item => <Link key={item.slug} href={`/catalog/${item.slug}`}>{item.name}</Link>)}</nav>
    <form className="filters" action={searchPage ? "/search" : "/catalog"}>
      <label>Пошук<input name="q" type="search" defaultValue={query} maxLength={100} /></label>
      <label>Категорія<select name="category" defaultValue={category}><option value="">Усі категорії</option>{categories.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
      <label>Сортування<select name="sort" defaultValue={sort}><option value="">За замовчуванням</option><option value="price-asc">Спочатку дешевші</option><option value="price-desc">Спочатку дорожчі</option></select></label>
      <button className="primary">Застосувати</button><Link href="/catalog">Скинути</Link>
    </form>
    {results.length ? <div className="collection-grid">{results.map(product => <article key={product.slug}>
      {product.cover ? <Link href={`/product/${product.slug}`} className="photo catalog-photo">
        <Image src={`/api/media/${product.cover.id}?size=thumb`} alt={product.cover.alt} fill unoptimized />
      </Link> : <div className="photo" aria-hidden="true" />}
      <div className="card-copy"><p>{product.category}</p><h2><Link href={`/product/${product.slug}`}>{product.name}</Link></h2><span>{money(product.kopecks)}</span></div>
    </article>)}</div> : <p>{searchPage && !query ? "Введіть назву товару чи артикул." : "За цими параметрами товарів немає."}</p>}
    {total > 0 && <p>Товарів: {total}</p>}
    <nav aria-label="Сторінки каталогу">
      {page > 1 && <Link href={pageLink(page - 1)}>Попередня</Link>}
      {page * PAGE_SIZE < total && <Link href={pageLink(page + 1)}>Наступна</Link>}
    </nav>
  </main>;
}
