import Link from "next/link";
import { money } from "../../domain/catalog";
import { PAYMENT_LABEL_UK } from "../../domain/payment";
import { carrierNames, findVerifiedBranches, isCarrier, listDeliverySettlements, locationIdValid, verifiedBranchWhere } from "../../server/delivery-directory";
import { getDatabase } from "../../server/db";
import { checkoutSettings, makeCheckoutIntent } from "../../server/checkout";
import { promoCode, promotionDiscount } from "../../domain/promotions";
import { readCart, readCartLines } from "../storefront-cart";
import { GuestForm } from "./guest-form";

export default async function Checkout({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [lines, cart] = await Promise.all([readCartLines(), readCart()]);
  const params = await searchParams;
  const db = getDatabase();
  const config = checkoutSettings();
  const carrier = isCarrier(params.carrier) ? params.carrier : "NOVA_POSHTA";
  const settlement = typeof params.settlement === "string" ? params.settlement.trim().slice(0, 80) : "";
  const branchQuery = typeof params.branchQuery === "string" ? params.branchQuery.trim().slice(0, 80) : "";
  const rawCode = typeof params.promo === "string" ? params.promo.trim().slice(0, 24) : "";
  const code = rawCode ? promoCode(rawCode) : null;
  const page = typeof params.page === "string" && /^\d{1,3}$/.test(params.page) ? Math.max(1, Math.min(100, Number(params.page))) : 1;
  const canBrowse = Boolean(db && lines.length);
  const settlements = db && lines.length ? await listDeliverySettlements(db, carrier) : [];
  const branches = db && lines.length && settlement.length >= 2
    ? await findVerifiedBranches(db, { carrier, settlement, branchQuery, page })
    : [];
  const selected = db && lines.length && locationIdValid(params.branch) ? await db.shippingLocation.findFirst({
    where: verifiedBranchWhere(params.branch, carrier), select: { id: true, settlement: true, address: true },
  }) : null;
  const cartValid = lines.length > 0 && lines.length === Object.keys(cart).length &&
    lines.every(line => line.availableQuantity >= line.quantity);
  const subtotal = lines.reduce((total, line) => total + line.lineTotal, 0);
  const promo = db && config && cartValid && code ? await db.promoCode.findUnique({ where: { code } }) : null;
  const discount = promo ? promotionDiscount(promo, subtotal) : null;
  const intent = config && cartValid && selected && (!rawCode || discount) ? makeCheckoutIntent({
    locationId: selected.id, locationLabel: `${selected.settlement}, ${selected.address}`, termsVersion: config.termsVersion,
    lines: lines.map(line => ({ variantId: line.id, quantity: line.quantity, expectedPriceKopecks: line.kopecks })),
    ...(code && discount ? { promotion: { code, expectedDiscount: discount } } : {}),
  }, config.secret) : null;
  const deliveryLink = (nextPage: number, branch?: string) =>
    `/checkout?${new URLSearchParams({ carrier, settlement, branchQuery, page: String(nextPage), ...(rawCode ? { promo: rawCode } : {}), ...(branch ? { branch } : {}) })}`;
  return <main className="section shell">
    <h1>Оформлення замовлення</h1>
    <div className="order-grid">
      <section><h2>Оплата</h2><p>{PAYMENT_LABEL_UK}</p>
        <h2>Доставка до відділення</h2>
        <p>Вартість доставки й комісія за післяплату визначаються за тарифами перевізника та не входять у зазначену суму за товари.</p>
        {!config && <p>Оформлення замовлень поки недоступне.</p>}
        {canBrowse && <>
          <form action="/checkout" className="filters">
            {rawCode && <input type="hidden" name="promo" value={rawCode} />}
            <label>Перевізник<select name="carrier" defaultValue={carrier}>
              {Object.entries(carrierNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select></label>
            <label>Населений пункт<input type="search" name="settlement" list="delivery-settlements" defaultValue={settlement} minLength={2} maxLength={80} required /></label>
            <datalist id="delivery-settlements">{settlements.map(item => <option key={item.settlement} value={item.settlement} />)}</datalist>
            <label>Номер або адреса відділення<input type="search" name="branchQuery" defaultValue={branchQuery} maxLength={80} /></label>
            <button className="primary">Знайти відділення</button>
          </form>
          {settlement.length >= 2 && !branches.length && <p>У резервному довіднику немає підтверджених відділень за цим запитом.</p>}
          {branches.length > 0 && <ul>{branches.slice(0, 10).map(branch => <li key={branch.id}>
            <Link href={deliveryLink(page, branch.id)}>{branch.settlement} · {branch.branchNumber && `№${branch.branchNumber} · `}{branch.address}</Link>
          </li>)}</ul>}
          <nav aria-label="Сторінки відділень">
            {page > 1 && <Link href={deliveryLink(page - 1)}>Попередня</Link>}
            {page < 100 && branches.length > 10 && <Link href={deliveryLink(page + 1)}>Наступна</Link>}
          </nav>
          {selected && <p role="status">Вибрано: {carrierNames[carrier]} · {selected.settlement} · {selected.address}</p>}
          {params.branch && !selected && <p role="alert">Вибране відділення більше недоступне.</p>}
        </>}
        {lines.length > 0 && !cartValid && <p role="alert">Деякі позиції стали недоступними. Перевірте кошик.</p>}
        {config && intent && <GuestForm key={selected?.id} intent={intent} termsUrl={config.termsUrl} privacyUrl={config.privacyUrl} />}
        <Link href="/cart">Повернутися до кошика</Link>
      </section>
      <aside className="summary"><h2>Підсумок</h2>
        {lines.length ? <>
          <ul>{lines.map(line => <li key={line.id}>{line.name}{line.variant && ` · ${line.variant}`} × {line.quantity} · {money(line.lineTotal)}</li>)}</ul>
          <p>Товари: {money(subtotal)}</p>
          {config && <form action="/checkout" className="filters">
            <input type="hidden" name="carrier" value={carrier} /><input type="hidden" name="settlement" value={settlement} />
            <input type="hidden" name="branchQuery" value={branchQuery} />
            {selected && <input type="hidden" name="branch" value={selected.id} />}
            <label>Промокод<input name="promo" defaultValue={rawCode} maxLength={24} /></label>
            <button className="primary">Застосувати</button>
            {rawCode && <Link href={`/checkout?${new URLSearchParams({ carrier, settlement, branchQuery, ...(selected ? { branch: selected.id } : {}) })}`}>Прибрати промокод</Link>}
          </form>}
          {config && rawCode && !discount && <p role="alert">Промокод недоступний для цього кошика.</p>}
          {discount && <p>Знижка: −{money(discount)} · Післяплата за товари: {money(subtotal - discount)}</p>}
        </> : <p>Ваш кошик порожній.</p>}
      </aside>
    </div>
  </main>;
}
