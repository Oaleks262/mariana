import Link from "next/link";
import Image from "next/image";
import { MAX_QUANTITY } from "../../domain/cart";
import { money } from "../../domain/catalog";
import { productMediaUrl } from "../../domain/product-media";
import { changeCart } from "../cart-actions";
import { readCart, readCartLines } from "../storefront-cart";
import { StoreFooter, StoreHeader } from "../store-header";
import { QuantityField } from "../quantity-field";

function CartActionIcon({ action }: { action: "update" | "remove" }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {action === "update" ? <><path d="M20 5v5h-5"/><path d="M20 10a8 8 0 1 0-.9 7"/></> :
      <><path d="M4 7h16m-10 4v6m4-6v6M9 7V4h6v3M6 7l1 13h10l1-13"/></>}
  </svg>;
}

export default async function CartPage({ searchParams }: { searchParams: Promise<{ issue?: string }> }) {
  const [lines, cart] = await Promise.all([readCartLines(), readCart()]);
  const availableIds = new Set(lines.map(line => line.id));
  const removed = Object.keys(cart).filter(id => !availableIds.has(id));
  const { issue } = await searchParams;

  return <><StoreHeader screen="cart" /><main className="section shell cart-page">
    <h1>Кошик</h1>
    {issue === "stock" && <p role="alert">Товар недоступний у запитаній кількості.</p>}
    {issue === "limit" && <p role="alert">У кошику вже 50 різних позицій.</p>}
    {removed.map(id => <form key={id} action={changeCart} className="order-line">
      <p>Ця позиція більше недоступна.</p>
      <input type="hidden" name="slug" value={id} />
      <button className="cart-icon-button" name="quantity" value="0" aria-label="Видалити недоступну позицію" title="Видалити"><CartActionIcon action="remove" /></button>
    </form>)}
    {!lines.length ? <div className="order-line empty-cart"><h2>Ваш кошик порожній</h2><p>Додайте вироби з каталогу.</p><Link className="primary" href="/catalog">Перейти до каталогу</Link></div> :
      <div className="order-grid cart-grid">
        <div>{lines.map(line => <article className="order-line cart-item" key={line.id}>
          {line.cover && <Link href={`/product/${line.slug}`} className="photo cart-item-photo"><Image src={productMediaUrl(line.cover.id, true)} alt={line.cover.alt} fill unoptimized /></Link>}
          <div><h2><Link href={`/product/${line.slug}`}>{line.name}</Link></h2>
            {line.variant && <p>{line.variant}</p>}
            {line.availableQuantity < line.quantity && <p>Залишок змінився. Доступно: {line.availableQuantity}.</p>}
            <p><strong>{money(line.lineTotal)}</strong>{line.quantity > 1 && ` · ${money(line.kopecks)} за одиницю`}</p>
            <div className="cart-controls">
              <form id={`cart-update-${line.id}`} action={changeCart} className="cart-change">
                <input type="hidden" name="slug" value={line.id} />
                <QuantityField key={line.quantity} initial={line.quantity} max={MAX_QUANTITY} />
              </form>
              <div className="cart-icon-actions">
                <button type="submit" form={`cart-update-${line.id}`} className="cart-icon-button" aria-label="Оновити кількість" title="Оновити кількість"><CartActionIcon action="update" /></button>
                <form action={changeCart}>
                  <input type="hidden" name="slug" value={line.id} />
                  <button className="cart-icon-button" name="quantity" value="0" aria-label="Видалити товар" title="Видалити товар"><CartActionIcon action="remove" /></button>
                </form>
              </div>
            </div>
          </div>
        </article>)}</div>
        <aside className="summary"><h2>Підсумок</h2><dl className="summary-rows">
          <div><dt>Оплата</dt><dd>При отриманні (післяплата)</dd></div>
          <div><dt>Доставка</dt><dd>За тарифами перевізника</dd></div>
          <div className="summary-total"><dt>Разом за товари</dt><dd>{money(lines.reduce((total, line) => total + line.lineTotal, 0))}</dd></div>
        </dl><Link className="primary" href="/checkout">До оформлення</Link></aside>
      </div>}
  </main><StoreFooter desktopOnly /></>;
}
