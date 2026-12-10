import Link from "next/link";
import { getCategories, listProducts, PAGE_SIZE } from "../../server/catalog";
import { notFound, redirect } from "next/navigation";
import { ProductCard } from "../product-card";
import { StoreFooter, StoreHeader } from "../store-header";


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
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (page > totalPages) redirect(pageLink(totalPages));
  const pageNumbers = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter(number => number >= 1 && number <= totalPages).sort((a, b) => a - b);

  const filters = <form className="catalog-filter-fields" action={searchPage ? "/search" : "/catalog"}>
      <label>Пошук<input name="q" type="search" defaultValue={query} maxLength={100} /></label>
      <label>Категорія<select name="category" defaultValue={category}><option value="">Усі категорії</option>{categories.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
      <label>Сортування<select name="sort" defaultValue={sort}><option value="">За замовчуванням</option><option value="price-asc">Спочатку дешевші</option><option value="price-desc">Спочатку дорожчі</option></select></label>
      <button className="primary">Застосувати</button><Link href="/catalog">Скинути</Link>
  </form>;

  return <><StoreHeader /><main className="section shell catalog-page">
    <nav className="breadcrumb" aria-label="Хлібні крихти"><Link href="/">Головна</Link><span aria-hidden="true">/</span><Link href="/catalog">Каталог</Link></nav>
    <h1>{searchPage ? "Пошук" : selected?.name ?? "Каталог виробів"}</h1>
    <nav className="category-links" aria-label="Категорії"><Link href="/catalog">Усі вироби</Link>{categories.map(item =>
      <Link key={item.slug} href={`/catalog/${item.slug}`} aria-current={item.slug === selected?.slug ? "page" : undefined}>{item.name}</Link>)}</nav>
    <div className="catalog-layout">
      <aside className="catalog-sidebar"><h2>Фільтри</h2>{filters}</aside>
      <details className="catalog-mobile-filters"><summary>Фільтри й сортування</summary>{filters}</details>
      <section aria-label="Вироби">
        <p className="catalog-count">Товарів: {total}</p>
        {results.length ? <div className="collection-grid product-grid">{results.map(product => <ProductCard key={product.slug} product={product} />)}</div>
          : <p>{searchPage && !query ? "Введіть назву товару чи артикул." : "За цими параметрами товарів немає."}</p>}
        {totalPages > 1 && <nav className="catalog-pagination" aria-label="Сторінки каталогу">
          {page > 1 ? <Link href={pageLink(page - 1)} aria-label="Попередня сторінка">‹</Link> : <span aria-hidden="true">‹</span>}
          {pageNumbers.flatMap((number, index) => [
            index > 0 && number - pageNumbers[index - 1] > 1 && <span key={`gap-${number}`} aria-hidden="true">…</span>,
            number === page ? <span key={number} aria-current="page" aria-label={`Сторінка ${number}`}>{number}</span> :
              <Link key={number} href={pageLink(number)} aria-label={`Сторінка ${number}`}>{number}</Link>,
          ])}
          {page < totalPages ? <Link href={pageLink(page + 1)} aria-label="Наступна сторінка">›</Link> : <span aria-hidden="true">›</span>}
        </nav>}
      </section>
    </div>
  </main><StoreFooter /></>;
}
