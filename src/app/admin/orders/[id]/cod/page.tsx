import Link from "next/link";
import { notFound } from "next/navigation";
import { locationIdValid } from "../../../../../domain/branch-list";
import { money } from "../../../../../domain/catalog";
import { businessDay, codSummary } from "../../../../../domain/cod-ledger";
import { requireAdmin } from "../../../session";
import { saveCollection, saveSettlement } from "./actions";

const issues: Record<string, string> = {
  invalid: "Перевірте суму, дату, номер реєстру та пояснення утримань.",
  permission: "Для цієї дії потрібен доступ власника.",
  state: "Спочатку позначте замовлення відправленим і підтвердьте стягнення перед внесенням виплати.",
  conflict: "Для цього запису вже збережено інші дані. Звірте їх із документом перевізника.",
  amount: "Виплата разом з утриманнями перевищує залишок до звірки.",
};
const formatDate = new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", dateStyle: "medium" });

export default async function CodPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; issue?: string }>;
}) {
  const { db } = await requireAdmin(true);
  const [{ id }, { saved, issue }] = await Promise.all([params, searchParams]);
  if (!locationIdValid(id)) notFound();
  const record = await db.cashOnDeliveryRecord.findUnique({
    where: { orderId: id },
    select: {
      expectedKopecks: true, collectedKopecks: true, collectedAt: true,
      order: { select: { status: true, shipment: { select: { dispatchedAt: true, trackingNumber: true } } } },
      settlements: { orderBy: [{ settledAt: "desc" }, { id: "asc" }] },
    },
  });
  if (!record) notFound();
  const { net, deductions, outstanding, discrepancy } = codSummary(record.expectedKopecks, record.collectedKopecks, record.settlements);
  const today = businessDay(new Date());
  const dispatched = record.order.status === "SHIPPED" && record.order.shipment;
  return <main className="section shell">
    <Link href={`/admin/orders?number=${id}`}>До замовлення</Link>
    <h1>Звірка післяплати</h1>
    <p>Замовлення {id}{record.order.shipment && ` · Накладна ${record.order.shipment.trackingNumber}`}</p>
    {saved === "1" && <p role="status">Запис збережено.</p>}
    {typeof issue === "string" && Object.hasOwn(issues, issue) && <p role="alert">{issues[issue]}</p>}
    <div className="order-grid">
      <section className="order-line">
        <h2>Стягнення з покупця</h2>
        <p>До стягнення: {money(record.expectedKopecks)}</p>
        <p>Фактично стягнено: {record.collectedKopecks === null ? "Не підтверджено" : money(record.collectedKopecks)}</p>
        {record.collectedAt && <p>Дата стягнення: {formatDate.format(record.collectedAt)}</p>}
        {discrepancy !== null && discrepancy !== 0 && <p role="status">
          {discrepancy < 0 ? "Стягнено менше на " : "Стягнено більше на "}{money(Math.abs(discrepancy))}.
        </p>}
        {dispatched && record.collectedKopecks === null && <form action={saveCollection} className="filters">
          <input type="hidden" name="orderId" value={id} />
          <label>Сума за документом, грн<input name="amount" inputMode="decimal" maxLength={11} required /></label>
          <label>Дата<input name="day" type="date" min={businessDay(dispatched.dispatchedAt)} max={today} required /></label>
          <button className="primary">Підтвердити стягнення</button>
        </form>}
      </section>
      <section className="order-line">
        <h2>Зарахування магазину</h2>
        <p>Фактично зараховано: {money(net)}</p>
        <p>Утримано перевізником: {money(deductions)}</p>
        <p>Залишок до звірки: {outstanding === null ? "Невідомо" : money(outstanding)}</p>
        {dispatched && record.collectedAt && outstanding !== null && outstanding > 0 && <form action={saveSettlement} className="filters">
          <input type="hidden" name="orderId" value={id} />
          <label>Номер документа<input name="reference" minLength={3} maxLength={80} required /></label>
          <label>Зараховано, грн<input name="amount" inputMode="decimal" maxLength={11} required /></label>
          <label>Утримано, грн<input name="deductions" inputMode="decimal" maxLength={11} /></label>
          <label>Причина утримання<input name="deductionNote" maxLength={240} /></label>
          <label>Дата<input name="day" type="date" min={businessDay(record.collectedAt)} max={today} required /></label>
          <button className="primary">Записати виплату</button>
        </form>}
        {!record.settlements.length && <p>Записів про виплати ще немає.</p>}
        {record.settlements.length > 0 && <ul>{record.settlements.map(entry => <li key={entry.id}>
          {formatDate.format(entry.settledAt)} · {entry.reference} · {money(entry.settledKopecks)}
          {entry.deductedKopecks > 0 && ` · утримано ${money(entry.deductedKopecks)} (${entry.deductionNote})`}
        </li>)}</ul>}
      </section>
    </div>
  </main>;
}
