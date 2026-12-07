import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { locationIdValid } from "../../../../../domain/branch-list";
import { businessDay } from "../../../../../domain/cod-ledger";
import { money } from "../../../../../domain/catalog";
import { requireAdmin } from "../../../session";
import { cancelFromPanel, recordInspection, registerReturn, saveManualRefund } from "./actions";

const issues: Record<string, string> = {
  invalid: "Перевірте причину, кількість і підтвердження огляду.",
  state: "Ця дія недоступна в поточному статусі замовлення.",
  quantity: "Вказана кількість перевищує доступну для повернення або фактично повернуту.",
  permission: "Для цієї дії потрібен доступ власника.",
  conflict: "Цей запис уже збережено з іншими даними.",
  "refund-limit": "Загальна сума повернень перевищує фактично стягнуту післяплату.",
};
const success: Record<string, string> = {
  cancel: "Замовлення скасовано. Зарезервовані одиниці повернено в залишок.",
  return: "Повернення зареєстровано. Залишок оновиться після огляду.",
  inspection: "Огляд збережено. Придатні одиниці повернено в продаж.",
  refund: "Запис про виконане повернення коштів збережено.",
};

export default async function OrderReturns({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; issue?: string }>;
}) {
  const { db } = await requireAdmin(true);
  const [{ id }, { saved, issue }] = await Promise.all([params, searchParams]);
  if (!locationIdValid(id)) notFound();
  const order = await db.order.findUnique({
    where: { id },
    select: {
      status: true,
      cashOnDelivery: { select: { collectedKopecks: true } },
      items: { select: { id: true, productName: true, sku: true, quantity: true, returnedLines: { select: { quantity: true } } } },
      returns: { orderBy: { createdAt: "desc" }, include: {
        lines: { include: { orderItem: { select: { productName: true, sku: true } } } },
        refunds: { orderBy: { refundedAt: "desc" } },
      } },
    },
  });
  if (!order) notFound();
  const remaining = order.items.map(item => ({
    ...item, remaining: item.quantity - item.returnedLines.reduce((sum, line) => sum + line.quantity, 0),
  })).filter(item => item.remaining > 0);
  const totalRefunded = order.returns.flatMap(entry => entry.refunds).reduce((total, row) => total + row.amount, 0);
  const refundable = Math.max(0, (order.cashOnDelivery?.collectedKopecks ?? 0) - totalRefunded);
  return <main className="section shell">
    <Link href={`/admin/orders?number=${id}`}>До замовлення</Link>
    <h1>Скасування й повернення</h1>
    <p>Замовлення {id}</p>
    {typeof saved === "string" && Object.hasOwn(success, saved) && <p role="status">{success[saved]}</p>}
    {typeof issue === "string" && Object.hasOwn(issues, issue) && <p role="alert">{issues[issue]}</p>}
    {(order.status === "NEW" || order.status === "CONFIRMED") && <form className="order-line guest-form" action={cancelFromPanel}>
      <h2>Скасувати до відправлення</h2><input type="hidden" name="orderId" value={id} />
      <label>Причина скасування<input name="reason" minLength={3} maxLength={500} required /></label>
      <button className="primary">Скасувати замовлення</button>
    </form>}
    {order.status === "CANCELLED" && <p>Замовлення скасовано.</p>}
    {order.status === "SHIPPED" && remaining.length > 0 && <form className="order-line guest-form" action={registerReturn}>
      <h2>Зареєструвати повернення</h2>
      <input type="hidden" name="orderId" value={id} /><input type="hidden" name="returnId" value={randomUUID()} />
      <label>Причина<input name="reason" minLength={3} maxLength={500} required /></label>
      {remaining.map(item => <label key={item.id}>{item.productName} · {item.sku} (до {item.remaining} шт.)
        <input type="number" name={`item:${item.id}`} min={0} max={item.remaining} defaultValue={0} required />
      </label>)}
      <button className="primary">Зареєструвати повернення</button>
    </form>}
    {order.returns.map(entry => <article className="order-line" key={entry.id}>
      <h2>{entry.inspectedAt ? "Оглянуто" : "Очікує фізичного огляду"}</h2>
      <p>{entry.reason}</p>
      {entry.inspectedAt ? <ul>{entry.lines.map(line => <li key={line.orderItemId}>
        {line.orderItem.productName} · повернуто {line.quantity}, придатно {line.resalable}
      </li>)}</ul> : <form action={recordInspection} className="guest-form">
        <input type="hidden" name="orderId" value={id} /><input type="hidden" name="returnId" value={entry.id} />
        {entry.lines.map(line => <label key={line.orderItemId}>{line.orderItem.productName} · {line.orderItem.sku}, придатно з {line.quantity} шт.
          <input type="number" name={`item:${line.orderItemId}`} min={0} max={line.quantity} defaultValue={0} required />
        </label>)}
        <label className="terms-checkbox"><input name="received" type="checkbox" required /><span>Посилку отримано й товар фізично оглянуто.</span></label>
        <button className="primary">Зберегти результат огляду</button>
      </form>}
      {entry.inspectedAt && <>
        {entry.refunds.length > 0 && <ul>{entry.refunds.map(refund =>
          <li key={refund.id}>{businessDay(refund.refundedAt)} · {refund.reference} · {money(refund.amount)}</li>
        )}</ul>}
        {refundable > 0 && <form action={saveManualRefund} className="filters">
          <input type="hidden" name="orderId" value={id} /><input type="hidden" name="returnId" value={entry.id} />
          <label>Вже повернуто покупцю, грн<input name="amount" inputMode="decimal" maxLength={11} required /></label>
          <label>Номер документа<input name="reference" minLength={3} maxLength={80} required /></label>
          <label>Дата<input type="date" name="day" min={businessDay(entry.inspectedAt)} max={businessDay(new Date())} required /></label>
          <button className="primary">Записати виконане повернення коштів</button>
        </form>}
      </>}
    </article>)}
  </main>;
}
