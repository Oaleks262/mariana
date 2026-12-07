import Link from "next/link";
import { requireAdmin } from "../session";

export default async function ReturnsIndex({ searchParams }: { searchParams: Promise<{ page?: string; pending?: string }> }) {
  const { db } = await requireAdmin(true);
  const { page: value, pending } = await searchParams;
  const page = typeof value === "string" && /^\d{1,4}$/.test(value) ? Math.max(1, Number(value)) : 1;
  const size = 25;
  const rows = await db.returnCase.findMany({
    where: pending === "1" ? { inspectedAt: null } : {},
    orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: size + 1, skip: (page - 1) * size,
    select: { id: true, orderId: true, reason: true, inspectedAt: true },
  });
  const href = (number: number) => `/admin/returns?${new URLSearchParams({ page: String(number), pending: pending === "1" ? "1" : "" })}`;
  return <main className="section shell">
    <h1>Повернення</h1>
    <nav aria-label="Фільтри повернень"><Link href="/admin/returns">Усі</Link><Link href="/admin/returns?pending=1">Очікують огляду</Link></nav>
    {!rows.length && <p>Повернень за цим запитом немає.</p>}
    {rows.slice(0, size).map(entry => <article className="order-line" key={entry.id}>
      <h2>{entry.inspectedAt ? "Оглянуто" : "Очікує огляду"}</h2><p>{entry.reason}</p>
      <Link href={`/admin/orders/${entry.orderId}/returns`}>Відкрити повернення замовлення {entry.orderId}</Link>
    </article>)}
    <nav aria-label="Сторінки повернень">
      {page > 1 && <Link href={href(page - 1)}>Попередня</Link>}
      {rows.length > size && <Link href={href(page + 1)}>Наступна</Link>}
    </nav>
  </main>;
}
