import Link from "next/link";
import { MAX_QUANTITY } from "../../domain/cart";
import { money } from "../../domain/catalog";
import { PAYMENT_LABEL_UK } from "../../domain/payment";
import { changeCart } from "../cart-actions";
import { readCart, readCartLines } from "../storefront-cart";

export default async function CartPage({ searchParams }: { searchParams: Promise<{ issue?: string }> }) {
  const [lines, cart] = await Promise.all([readCartLines(), readCart()]);
  const availableIds = new Set(lines.map(line => line.id));
  const removed = Object.keys(cart).filter(id => !availableIds.has(id));
  const { issue } = await searchParams;
  return <main className="section shell">
    <nav aria-label="Навігація магазину"><Link href="/">Головна</Link><Link href="/catalog">Каталог</Link></nav>
    <h1>Кошик</h1>
    {issue === "stock" && <p role="alert">Товар недоступний у запитаній кількості.</p>}
    {issue === "limit" && <p role="alert">У кошику вже 50 різних позицій.</p>}
    {removed.map(id => <form key={id} action={changeCart} className="order-line">
      <p>Ця позиція більше недоступна.</p>
      <input type="hidden" name="slug" value={id} />
      <button className="text-button" name="quantity" value="0">Видалити недоступну позицію</button>
    </form>)}
    {!lines.length ? <><p>Ваш кошик порожній.</p><Link className="primary" href="/catalog">Перейти до каталогу</Link></> :
      <div className="order-grid">
        <div>{lines.map(line => <article className="order-line" key={line.id}>
          <h2><Link href={`/product/${line.slug}`}>{line.name}</Link></h2>
          {line.variant && <p>{line.variant}</p>}
          {line.availableQuantity < line.quantity && <p>Залишок змінився. Доступно: {line.availableQuantity}.</p>}
          <p>{money(line.kopecks)} за одиницю · {money(line.lineTotal)} за позицію</p>
          <form action={changeCart} className="filters">
            <input type="hidden" name="slug" value={line.id} />
            <label>Кількість<input type="number" name="quantity" min={1} max={MAX_QUANTITY} defaultValue={line.quantity} required /></label>
            <button className="primary">Оновити</button>
          </form>
          <form action={changeCart}>
            <input type="hidden" name="slug" value={line.id} />
            <button className="text-button" name="quantity" value="0">Видалити</button>
          </form>
        </article>)}</div>
        <aside className="summary"><h2>Підсумок</h2><p>Товари: {money(lines.reduce((total, line) => total + line.lineTotal, 0))}</p><p>{PAYMENT_LABEL_UK}</p><Link className="primary" href="/checkout">До оформлення</Link></aside>
      </div>}
  </main>;
}
