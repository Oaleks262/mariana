import { businessDay } from "../../../domain/cod-ledger";
import { periodReport, reportPeriod } from "../../../server/admin-period";
import { requireAdmin } from "../session";

const money = (value: bigint) => `${new Intl.NumberFormat("uk-UA").format(value / 100n)},${String(value % 100n).padStart(2, "0")} ₴`;

export default async function Reports({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { db } = await requireAdmin(true);
  const params = await searchParams;
  const period = reportPeriod(typeof params.from === "string" ? params.from : undefined, typeof params.to === "string" ? params.to : undefined);
  const report = period ? await periodReport(db, period) : null;
  return <main className="section shell">
    <h1>Звіт за період</h1>
    <p>Дати включні за київським часом. Створення замовлення, відправлення, стягнення і зарахування рахуються за датою відповідної події.</p>
    <form className="filters" action="/admin/reports">
      <label>Початок<input type="date" name="from" defaultValue={period?.from} max={businessDay(new Date())} required /></label>
      <label>Кінець<input type="date" name="to" defaultValue={period?.to} max={businessDay(new Date())} required /></label>
      <button className="primary">Показати звіт</button>
    </form>
    {!period && <p role="alert">Вкажіть коректні дати. Максимальний період — 366 днів.</p>}
    {report && period && <section className="order-line">
      <h2>Підсумки</h2>
      <a href={`/admin/reports/export?${new URLSearchParams(period)}`}>Завантажити CSV</a>
      <dl className="admin-metrics">
        <div><dt>Створено замовлень</dt><dd>{report.orders.toString()}</dd></div>
        <div><dt>З них скасовано</dt><dd>{report.cancelled.toString()}</dd></div>
        <div><dt>Вартість нескасованих замовлень</dt><dd>{money(report.orderValue)}</dd></div>
        <div><dt>Передано перевізникам</dt><dd>{report.dispatched.toString()}</dd></div>
        <div><dt>Оглянуто повернень</dt><dd>{report.inspectedReturns.toString()}</dd></div>
        <div><dt>Стягнено з покупців</dt><dd>{money(report.collected)}</dd></div>
        <div><dt>Зараховано магазину</dt><dd>{money(report.paid)}</dd></div>
        <div><dt>Утримано перевізниками</dt><dd>{money(report.deducted)}</dd></div>
        <div><dt>Повернено покупцям</dt><dd>{money(report.refunded)}</dd></div>
        <div><dt>Окремо оплачені операційні витрати</dt><dd>{money(report.expenses)}</dd></div>
      </dl>
    </section>}
  </main>;
}
