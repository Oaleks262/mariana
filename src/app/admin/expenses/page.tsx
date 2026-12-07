import { randomUUID } from "node:crypto";
import Link from "next/link";
import { businessDay } from "../../../domain/cod-ledger";
import { money } from "../../../domain/catalog";
import { expenseCategories } from "../../../server/admin-expenses";
import { requireAdmin } from "../session";
import { annulExpense, recordExpense } from "./actions";

const issues: Record<string, string> = {
  invalid: "Перевірте суму, категорію, дату й опис.", permission: "Потрібен доступ власника.",
  conflict: "Запис уже змінено або анульовано.",
};
const size = 25;

export default async function Expenses({ searchParams }: { searchParams: Promise<{ page?: string; saved?: string; issue?: string }> }) {
  const { db } = await requireAdmin(true);
  const { page: value, saved, issue } = await searchParams;
  const page = typeof value === "string" && /^\d{1,4}$/.test(value) ? Math.max(1, Number(value)) : 1;
  const records = await db.operatingExpense.findMany({
    orderBy: [{ paidAt: "desc" }, { id: "asc" }], take: size + 1, skip: (page - 1) * size,
  });
  return <main className="section shell">
    <h1>Операційні витрати</h1>
    <p>Вносьте витрати, які магазин оплатив окремо. Комісії та утримання, вже записані у звірці післяплати, сюди не дублюйте.</p>
    {saved === "1" && <p role="status">Зміни збережено.</p>}
    {typeof issue === "string" && Object.hasOwn(issues, issue) && <p role="alert">{issues[issue]}</p>}
    <form action={recordExpense} className="filters order-line">
      <input type="hidden" name="id" value={randomUUID()} />
      <label>Категорія<select name="category">{Object.entries(expenseCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Сума, грн<input name="amount" inputMode="decimal" maxLength={11} required /></label>
      <label>Дата оплати<input type="date" name="day" max={businessDay(new Date())} required /></label>
      <label>Опис або номер документа<input name="note" minLength={3} maxLength={300} required /></label>
      <button className="primary">Записати витрату</button>
    </form>
    {!records.length && <p>Записаних витрат немає.</p>}
    {records.slice(0, size).map(record => <article className="order-line" key={record.id}>
      <h2>{expenseCategories[record.category as keyof typeof expenseCategories] ?? "Інше"} · {money(record.amount)}</h2>
      <p>{businessDay(record.paidAt)} · {record.note}</p>
      {record.voidedAt ? <p>Анульовано</p> : <form action={annulExpense} className="filters">
        <input type="hidden" name="id" value={record.id} />
        <label>Причина анулювання<input name="reason" minLength={3} maxLength={300} required /></label>
        <button className="text-button">Анульовати запис</button>
      </form>}
    </article>)}
    <nav aria-label="Сторінки витрат">
      {page > 1 && <Link href={`/admin/expenses?page=${page - 1}`}>Попередня</Link>}
      {records.length > size && <Link href={`/admin/expenses?page=${page + 1}`}>Наступна</Link>}
    </nav>
  </main>;
}
