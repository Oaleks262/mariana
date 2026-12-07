import Link from "next/link";
import { requireAdmin } from "../session";

const size = 25;

export default async function Inventory({ searchParams }: { searchParams: Promise<{ page?: string; q?: string; low?: string }> }) {
  const { db } = await requireAdmin(true);
  const params = await searchParams;
  const page = typeof params.page === "string" && /^\d{1,4}$/.test(params.page) ? Math.max(1, Number(params.page)) : 1;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const low = params.low === "1";
  const variants = await db.productVariant.findMany({
    where: {
      active: true, product: { status: "PUBLISHED" }, availableQuantity: low ? { lte: 2 } : undefined,
      OR: q ? [{ sku: { contains: q, mode: "insensitive" } }, { product: { name: { contains: q, mode: "insensitive" } } }] : undefined,
    },
    orderBy: [{ availableQuantity: "asc" }, { sku: "asc" }],
    skip: (page - 1) * size, take: size + 1,
    select: { id: true, name: true, sku: true, availableQuantity: true, product: { select: { name: true } } },
  });
  const link = (number: number) => `/admin/inventory?${new URLSearchParams({ page: String(number), q, low: low ? "1" : "" })}`;
  return <main className="section shell">
    <h1>Залишки</h1>
    <p>Доступна кількість активних варіантів опублікованих товарів. Зарезервовані одиниці вже виключені.</p>
    <form className="filters" action="/admin/inventory">
      <label>Товар або артикул<input type="search" name="q" defaultValue={q} maxLength={120} /></label>
      <label>Лише до 2 шт.<input name="low" type="checkbox" value="1" defaultChecked={low} /></label>
      <button className="primary">Знайти</button>
    </form>
    {!variants.length && <p>Варіантів за цим запитом немає.</p>}
    {variants.length > 0 && <div className="admin-table"><table>
      <caption>Доступні залишки за артикулами</caption>
      <thead><tr><th scope="col">Товар</th><th scope="col">Варіант</th><th scope="col">Артикул</th><th scope="col">Доступно</th></tr></thead>
      <tbody>{variants.slice(0, size).map(variant => <tr key={variant.id}>
        <td>{variant.product.name}</td><td>{variant.name}</td>
        <td><Link href={`/admin/products?q=${encodeURIComponent(variant.sku)}`}>{variant.sku}</Link></td>
        <td>{variant.availableQuantity}</td>
      </tr>)}</tbody>
    </table></div>}
    <nav aria-label="Сторінки залишків">
      {page > 1 && <Link href={link(page - 1)}>Попередня</Link>}
      {variants.length > size && <Link href={link(page + 1)}>Наступна</Link>}
    </nav>
  </main>;
}
