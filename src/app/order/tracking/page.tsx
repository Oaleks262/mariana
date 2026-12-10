import Link from "next/link";
import { cookies } from "next/headers";
import { checkoutSecret, readTrackingAccess, trackingCookie } from "../../../server/checkout";
import { getDatabase } from "../../../server/db";
import { carrierNames } from "../../../server/delivery-directory";
import { carrierTracking } from "../../../domain/telegram-orders";
import { telegramOrderConfig } from "../../../server/telegram-order-config";
import { PrivateTrackingAccess } from "./private-access";

const statuses = { NEW: "Очікує підтвердження", CONFIRMED: "Підтверджено", CANCELLED: "Скасовано", SHIPPED: "Відправлено" };

export const metadata = { robots: { index: false, follow: false }, title: "Відстеження замовлення" };

export default async function OrderTracking({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  const { link } = await searchParams;
  const bot = telegramOrderConfig();
  const token = (await cookies()).get(trackingCookie)?.value;
  const secret = checkoutSecret();
  const id = token && secret ? readTrackingAccess(token, secret) : null;
  const order = id ? await getDatabase()?.order.findUnique({
    where: { id },
    select: { id: true, status: true, carrier: true, shipment: { select: { trackingNumber: true } } },
  }) : null;

  return <main className="section shell">
    <h1>Відстеження замовлення</h1>
    {bot && <section className="order-line">
      <h2>Мої замовлення в Telegram</h2>
      <p>Підтвердьте номер, який ви вказали при оформленні, щоб побачити список замовлень і ТТН.</p>
      <a className="primary" href={`https://t.me/${bot.username}?start=orders`}>Відкрити Telegram-бота</a>
    </section>}
    <PrivateTrackingAccess />
    {link === "expired" && <p role="alert">Приватне посилання недійсне або його строк дії завершився.</p>}
    {order ? <section className="order-line">
      <h2>{statuses[order.status]}</h2>
      <p>Номер замовлення: {order.id}</p>
      <p>Перевізник: {carrierNames[order.carrier]}</p>
      {order.shipment && <>
        <p>Номер накладної: <strong>{order.shipment.trackingNumber}</strong></p>
        <a href={carrierTracking(order.carrier, order.shipment.trackingNumber)} target="_blank" rel="noreferrer">
          Відкрити відстеження перевізника
        </a>
      </>}
    </section> : <p>Для окремого замовлення скористайтеся приватним посиланням зі сторінки підтвердження. За потреби уточніть ТТН у майстерні.</p>}
    <p><Link href="/catalog">До каталогу</Link></p>
  </main>;
}
