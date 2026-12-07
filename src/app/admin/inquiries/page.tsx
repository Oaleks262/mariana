import Link from "next/link";
import { requireAdmin } from "../session";
import { closeInquiry } from "./actions";

export default async function Inquiries({ searchParams }: { searchParams: Promise<{ all?: string; page?: string; saved?: string }> }) {
  const { db } = await requireAdmin(true);
  const { all, page: value, saved } = await searchParams;
  const page = typeof value === "string" && /^\d{1,4}$/.test(value) ? Math.max(1, Number(value)) : 1;
  const rows = await db.storeInquiry.findMany({
    where: all === "1" ? {} : { closedAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * 20, take: 21,
  });
  const link = (number: number) => `/admin/inquiries?${new URLSearchParams({ all: all === "1" ? "1" : "", page: String(number) })}`;
  return <main className="section shell">
    <h1>Звернення</h1>
    {saved === "1" && <p role="status">Звернення позначено опрацьованим.</p>}
    <nav aria-label="Фільтр звернень"><Link href="/admin/inquiries">Нові</Link><Link href="/admin/inquiries?all=1">Усі</Link></nav>
    {!rows.length && <p>Звернень за цим запитом немає.</p>}
    {rows.slice(0, 20).map(row => <article className="order-line" key={row.id}>
      <h2>{row.kind === "WHOLESALE" ? "Оптовий запит" : "Індивідуальний запит"}</h2>
      <p>{row.name} · {row.phone}</p><div className="store-prose">{row.details}</div>
      {row.closedAt ? <p>Опрацьовано</p> : <form action={closeInquiry}>
        <input type="hidden" name="id" value={row.id} /><button className="primary">Позначити опрацьованим</button>
      </form>}
    </article>)}
    <nav aria-label="Сторінки звернень">
      {page > 1 && <Link href={link(page - 1)}>Попередня</Link>}
      {rows.length > 20 && <Link href={link(page + 1)}>Наступна</Link>}
    </nav>
  </main>;
}
