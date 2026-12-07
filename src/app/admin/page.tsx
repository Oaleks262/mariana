import Link from "next/link";
import { loadOwnerMetrics } from "../../server/admin-overview";
import { requireAdmin } from "./session";

const number = new Intl.NumberFormat("uk-UA");
const money = (value: bigint) => `${number.format(value / 100n)}${value % 100n ? `,${String(value % 100n).padStart(2, "0")}` : ""} ₴`;

export default async function AdminOverview({ searchParams }: { searchParams: Promise<{ issue?: string }> }) {
  const { db, admin } = await requireAdmin();
  const { issue } = await searchParams;
  const [products, owner] = await Promise.all([
    db.product.groupBy({ by: ["status"], _count: { _all: true } }),
    admin.role === "OWNER" ? loadOwnerMetrics(db) : null,
  ]);
  const count = (status: "PUBLISHED" | "DRAFT") => products.find(product => product.status === status)?._count._all ?? 0;
  return <main className="section shell">
    <h1>Огляд магазину</h1>
    {issue === "permission" && <p role="alert">Для цієї дії потрібен доступ власника.</p>}
    <section className="order-line">
      <h2>Каталог</h2>
      <dl className="admin-metrics">
        <div><dt>Опубліковані товари</dt><dd>{count("PUBLISHED")}</dd></div>
        <div><dt>Чернетки</dt><dd>{count("DRAFT")}</dd></div>
        {owner && <div><dt>Варіанти із залишком до 2 шт.</dt><dd>{owner.lowStock}</dd></div>}
      </dl>
      <Link href="/admin/products">Перейти до товарів</Link>
      {owner && <p><Link href="/admin/inventory?low=1">Переглянути низькі залишки</Link></p>}
    </section>
    {owner && <>
      <section className="order-line">
        <h2>Замовлення за поточним статусом</h2>
        <dl className="admin-metrics">
          <div><dt>Нові</dt><dd>{owner.orders.NEW ?? 0}</dd></div>
          <div><dt>Підтверджені</dt><dd>{owner.orders.CONFIRMED ?? 0}</dd></div>
          <div><dt>Відправлені</dt><dd>{owner.orders.SHIPPED ?? 0}</dd></div>
          <div><dt>Скасовані</dt><dd>{owner.orders.CANCELLED ?? 0}</dd></div>
        </dl>
        <Link href="/admin/orders">Перейти до замовлень</Link>
      </section>
      <section className="order-line">
        <h2>Післяплата за внесеними записами</h2>
        <dl className="admin-metrics">
          <div><dt>Вартість нескасованих замовлень</dt><dd>{money(owner.financial.orderValue)}</dd></div>
          <div><dt>Стягнено з покупців</dt><dd>{money(owner.financial.collected)}</dd></div>
          <div><dt>Зараховано магазину</dt><dd>{money(owner.financial.net)}</dd></div>
          <div><dt>Утримано перевізниками</dt><dd>{money(owner.financial.deductions)}</dd></div>
          <div><dt>До звірки після стягнення</dt><dd>{money(owner.financial.pending)}</dd></div>
        </dl>
      </section>
    </>}
  </main>;
}
