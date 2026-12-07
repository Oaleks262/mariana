import Link from "next/link";
import { money } from "../../../domain/catalog";
import { requireAdmin } from "../session";
import { createPromotion, stopPromotion } from "./actions";

const dates = new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", dateStyle: "medium", timeStyle: "short" });

export default async function Promotions({ searchParams }: { searchParams: Promise<{ page?: string; saved?: string; issue?: string }> }) {
  const { db } = await requireAdmin(true);
  const { page: value, saved, issue } = await searchParams;
  const page = typeof value === "string" && /^\d{1,4}$/.test(value) ? Math.max(1, Number(value)) : 1;
  const codes = await db.promoCode.findMany({ orderBy: [{ endsAt: "desc" }, { code: "asc" }], skip: (page - 1) * 25, take: 26 });
  const now = new Date();
  return <main className="section shell">
    <h1>Промокоди</h1>
    {saved === "1" && <p role="status">Зміни збережено.</p>}
    {issue === "invalid" && <p role="alert">Перевірте промокод, розмір знижки й ліміти.</p>}
    {issue === "duplicate" && <p role="alert">Такий промокод уже існує.</p>}
    <form action={createPromotion} className="filters order-line">
      <label>Код (латиниця, цифри, дефіс)<input name="code" minLength={3} maxLength={24} required /></label>
      <label>Тип<select name="type"><option value="fixed">Фіксована сума</option><option value="percent">Відсоток</option></select></label>
      <label>Знижка у грн або цілих %<input name="value" inputMode="decimal" maxLength={11} required /></label>
      <label>Мінімум за товари, грн<input name="minimum" inputMode="decimal" maxLength={11} /></label>
      <label>Кількість використань<input type="number" name="uses" min={1} max={100000} required /></label>
      <label>Строк дії, днів<input type="number" name="days" min={1} max={365} required /></label>
      <button className="primary">Створити промокод</button>
    </form>
    {!codes.length && <p>Промокодів ще немає.</p>}
    {codes.slice(0, 25).map(code => <article className="order-line" key={code.code}>
      <h2>{code.code}</h2>
      <p>{code.fixedKopecks === null ? `${(code.basisPoints ?? 0) / 100}%` : money(code.fixedKopecks)} · використано {code.used} із {code.usageLimit} · до {dates.format(code.endsAt)}</p>
      <p>{!code.active ? "Вимкнено" : code.endsAt <= now || code.used >= code.usageLimit ? "Дію завершено" : "Чинний"}</p>
      {code.active && <form action={stopPromotion}><input type="hidden" name="code" value={code.code} />
        <button className="text-button">Вимкнути промокод</button>
      </form>}
    </article>)}
    <nav aria-label="Сторінки промокодів">
      {page > 1 && <Link href={`/admin/promotions?page=${page - 1}`}>Попередня</Link>}
      {codes.length > 25 && <Link href={`/admin/promotions?page=${page + 1}`}>Наступна</Link>}
    </nav>
  </main>;
}
