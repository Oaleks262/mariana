import Link from "next/link";
import { cookies } from "next/headers";
import { getDatabase } from "../../../server/db";
import { checkoutSecret, makeTrackingAccess, readOrderReceipt, receiptCookie } from "../../../server/checkout";
import { carrierNames } from "../../../server/delivery-directory";
import { money } from "../../../domain/catalog";
import { telegramOrderConfig } from "../../../server/telegram-order-config";

export const metadata = { robots: { index: false, follow: false } };

export default async function OrderSuccess() {
  const jar = await cookies();
  const secret = checkoutSecret();
  const token = jar.get(receiptCookie)?.value;
  const bot = telegramOrderConfig();
  const id = secret && token ? readOrderReceipt(token, secret) : null;
  const order = id ? await getDatabase()?.order.findUnique({
    where: { id },
    select: {
      id: true, status: true, carrier: true, deliveryAddress: true, cashOnDelivery: { select: { expectedKopecks: true } },
      items: { select: { id: true, productName: true, variantName: true, quantity: true } },
    },
  }) : null;
  return <main className="section shell">
    <h1>{order ? "Дякуємо за замовлення!" : "Підтвердження недоступне"}</h1>
    {order && <section className="order-line">
      <p>Номер замовлення: <strong>{order.id}</strong></p>
      <p>{order.status === "CANCELLED" ? "Замовлення скасовано." : "Оплата при отриманні. За потреби зв’яжемося з вами для уточнення деталей."}</p>
      <p>{carrierNames[order.carrier]} · {order.deliveryAddress}</p>
      <ul>{order.items.map(item => <li key={item.id}>{item.productName} ({item.variantName}) × {item.quantity}</li>)}</ul>
      {order.cashOnDelivery && <p>Сума за товари: {money(order.cashOnDelivery.expectedKopecks)}</p>}
      <p>Доставку та комісію за післяплату перевізник розраховує окремо.</p>
      <Link href="/order/tracking">Відстежити замовлення</Link>
      {secret && <p><a href={`/order/tracking#${makeTrackingAccess(order.id, secret)}`}>Приватне посилання на замовлення</a> · збережіть, щоб відкрити з іншого пристрою протягом 45 днів.</p>}
      {bot && <p><a href={`https://t.me/${bot.username}?start=orders`}>Мої замовлення в Telegram</a></p>}
    </section>}
    <p><Link className="primary" href="/catalog">Продовжити покупки</Link></p>
  </main>;
}
