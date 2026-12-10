import Link from "next/link";
import { money } from "../../../domain/catalog";
import { PAYMENT_LABEL_UK } from "../../../domain/payment";
import { carrierNames, locationIdValid } from "../../../server/delivery-directory";
import { requireAdmin } from "../session";
import { confirmFromAdmin, dispatchFromAdmin } from "./actions";

const statusNames = { NEW: "Нове", CONFIRMED: "Підтверджено", CANCELLED: "Скасовано", SHIPPED: "Відправлено" } as const;
const issues: Record<string, string> = {
  "1": "Замовлення вже оброблено або строк резервації минув.",
  tracking: "Перевірте номер накладної.",
  permission: "Для цієї дії потрібен доступ власника.",
  state: "Відправити можна лише підтверджене замовлення без накладної.",
  duplicate: "Цей номер накладної вже внесено для іншого замовлення цього перевізника.",
};
const dates = new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Kyiv" });
const pageSize = 20;

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ issue?: string; saved?: string; page?: string; status?: string; number?: string }> }) {
  const { db } = await requireAdmin(true);
  const { issue, saved, page: rawPage, status: rawStatus, number: rawNumber } = await searchParams;
  const status = typeof rawStatus === "string" && Object.hasOwn(statusNames, rawStatus) ? rawStatus as keyof typeof statusNames : undefined;
  const number = typeof rawNumber === "string" ? rawNumber.trim().slice(0, 36) : "";
  const page = typeof rawPage === "string" && /^\d{1,4}$/.test(rawPage) ? Math.max(1, Number(rawPage)) : 1;
  const rows = await db.order.findMany({
    where: { status, ...(number ? { id: locationIdValid(number) ? number : "00000000-0000-0000-0000-000000000000" } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize + 1,
    select: {
      id: true, status: true, createdAt: true, reservationExpiresAt: true, carrier: true, deliveryAddress: true,
      firstName: true, lastName: true, phone: true,
      promoCode: true, discountKopecks: true,
      items: { select: { id: true, productName: true, sku: true, quantity: true, unitPriceKopecks: true,
        packedLengthMm: true, packedWidthMm: true, packedHeightMm: true, packedWeightGrams: true } },
      cashOnDelivery: { select: { expectedKopecks: true, collectedKopecks: true } },
      shipment: { select: { trackingNumber: true, dispatchedAt: true } },
    },
  });
  const pageLink = (value: number) => `/admin/orders?${new URLSearchParams({ page: String(value), status: status ?? "", number })}`;
  return <main className="section shell">
    <h1>Замовлення</h1>
    {saved === "1" && <p role="status">Замовлення підтверджено.</p>}
    {saved === "shipment" && <p role="status">Номер накладної збережено. Замовлення позначено відправленим.</p>}
    {typeof issue === "string" && Object.hasOwn(issues, issue) && <p role="alert">{issues[issue]}</p>}
    <form className="filters" action="/admin/orders">
      <label>Номер замовлення<input type="search" name="number" defaultValue={number} maxLength={36} /></label>
      <label>Статус<select name="status" defaultValue={status ?? ""}><option value="">Усі статуси</option>
        {Object.entries(statusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <button className="primary">Знайти</button>
    </form>
    {!rows.length && <p>Замовлень на цій сторінці немає.</p>}
    {rows.slice(0, pageSize).map(order => <details className="order-line" key={order.id}>
      <summary>{statusNames[order.status]} · {dates.format(order.createdAt)}</summary>
      <p>Ідентифікатор: {order.id}</p>
      <p>{order.firstName} {order.lastName} · {order.phone}</p>
      <p>{carrierNames[order.carrier]} · {order.deliveryAddress}</p>
      <ul>{order.items.map(item => <li key={item.id}>
        {item.productName} ({item.sku}) × {item.quantity} · {money(item.unitPriceKopecks * item.quantity)}
        {item.packedWeightGrams !== null && <div>Упакована одиниця · {item.packedLengthMm} × {item.packedWidthMm} × {item.packedHeightMm} мм · {item.packedWeightGrams} г</div>}
      </li>)}</ul>
      <p>{PAYMENT_LABEL_UK}</p>
      {order.promoCode && <p>Промокод {order.promoCode} · знижка {money(order.discountKopecks)}</p>}
      {order.cashOnDelivery && <>
        <p>До стягнення: {money(order.cashOnDelivery.expectedKopecks)}</p>
        <p>Отримано від покупця: {order.cashOnDelivery.collectedKopecks === null ? "не підтверджено" : money(order.cashOnDelivery.collectedKopecks)}</p>
      </>}
      {order.status === "NEW" && <p>Резервація до {dates.format(order.reservationExpiresAt)}</p>}
      {order.status === "NEW" && order.reservationExpiresAt > new Date() && <form action={confirmFromAdmin}>
        <input type="hidden" name="id" value={order.id} />
        <button className="primary">Підтвердити замовлення</button>
      </form>}
      {order.shipment && <p>Номер накладної: <strong>{order.shipment.trackingNumber}</strong> · {dates.format(order.shipment.dispatchedAt)}</p>}
      {order.cashOnDelivery && order.shipment && <p><Link href={`/admin/orders/${order.id}/cod`}>Звірити післяплату</Link></p>}
      <p><Link href={`/admin/orders/${order.id}/returns`}>Скасування й повернення</Link></p>
      {order.status === "CONFIRMED" && <form className="filters" action={dispatchFromAdmin}>
        <input type="hidden" name="id" value={order.id} />
        <label>Номер накладної<input name="tracking" maxLength={64} required /></label>
        <button className="primary">Зберегти й позначити відправленим</button>
      </form>}
    </details>)}
    <nav aria-label="Сторінки замовлень">
      {page > 1 && <Link href={pageLink(page - 1)}>Попередня</Link>}
      {rows.length > pageSize && <Link href={pageLink(page + 1)}>Наступна</Link>}
    </nav>
  </main>;
}
