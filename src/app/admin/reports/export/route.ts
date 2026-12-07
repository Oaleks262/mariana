import { periodReport, reportPeriod } from "../../../../server/admin-period";
import { requireAdmin } from "../../session";

const amount = (kopecks: bigint) => `${kopecks / 100n},${String(kopecks % 100n).padStart(2, "0")}`;

export async function GET(request: Request) {
  const { db } = await requireAdmin(true);
  const { searchParams } = new URL(request.url);
  const period = reportPeriod(searchParams.get("from") ?? undefined, searchParams.get("to") ?? undefined);
  if (!period) return new Response("Некоректний період.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const result = await periodReport(db, period);
  const rows = [
    ["Показник", "Значення"],
    ["Початок періоду", period.from],
    ["Кінець періоду", period.to],
    ["Створено замовлень", result.orders.toString()],
    ["З них скасовано", result.cancelled.toString()],
    ["Вартість нескасованих замовлень (грн)", amount(result.orderValue)],
    ["Передано перевізникам", result.dispatched.toString()],
    ["Оглянуто повернень", result.inspectedReturns.toString()],
    ["Стягнено з покупців (грн)", amount(result.collected)],
    ["Зараховано магазину (грн)", amount(result.paid)],
    ["Утримано перевізниками (грн)", amount(result.deducted)],
    ["Повернено покупцям (грн)", amount(result.refunded)],
    ["Окремо оплачені операційні витрати (грн)", amount(result.expenses)],
  ];
  return new Response(`\uFEFF${rows.map(row => row.join(";")).join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vovkun-${period.from}-${period.to}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
