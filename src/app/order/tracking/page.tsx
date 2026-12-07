import Link from "next/link";
import { cookies } from "next/headers";
import { checkoutSecret, readTrackingAccess, trackingCookie } from "../../../server/checkout";
import { getDatabase } from "../../../server/db";
import { carrierNames } from "../../../server/delivery-directory";

const statuses = { NEW: "Очікує підтвердження", CONFIRMED: "Підтверджено", CANCELLED: "Скасовано", SHIPPED: "Відправлено" };
const carrierTracking = { NOVA_POSHTA: "https://tracking.novaposhta.ua/#/uk/", UKRPOSHTA: "https://track.ukrposhta.ua/" };

export default async function OrderTracking() {
  const token = (await cookies()).get(trackingCookie)?.value;
  const secret = checkoutSecret();
  const id = token && secret ? readTrackingAccess(token, secret) : null;
  const order = id ? await getDatabase()?.order.findUnique({
    where: { id },
    select: { id: true, status: true, carrier: true, shipment: { select: { trackingNumber: true } } },
  }) : null;

  return <main className="section shell">
    <h1>Відстеження замовлення</h1>
    {order ? <section className="order-line">
      <h2>{statuses[order.status]}</h2>
      <p>Останнє замовлення в цьому браузері: {order.id}</p>
      <p>Перевізник: {carrierNames[order.carrier]}</p>
      {order.shipment && <>
        <p>Номер накладної: <strong>{order.shipment.trackingNumber}</strong></p>
        <a href={carrierTracking[order.carrier]} target="_blank" rel="noreferrer">
          Відкрити відстеження перевізника
        </a>
      </>}
    </section> : <p>У цьому браузері немає доступу до останнього замовлення. За потреби уточніть номер накладної у майстерні.</p>}
    <p><Link href="/catalog">До каталогу</Link></p>
  </main>;
}
