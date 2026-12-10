import Link from "next/link";
import { locationIdValid } from "../../../domain/branch-list";
import { isContentKey } from "../../../domain/store-pages";
import { promoCode } from "../../../domain/promotions";
import { requireAdmin } from "../session";

const scopes = {
  product: "Товари", category: "Категорії", variant: "Варіанти й залишки", image: "Фото",
  delivery: "Довідник доставки", order: "Замовлення й відправлення", cod: "Післяплата", account: "Користувачі", return: "Повернення", content: "Сторінки сайту",
  production: "Виробництво",
  expense: "Витрати",
  promo: "Промокоди",
  inquiry: "Звернення",
  checkout: "Приймання замовлень",
} as const;
const labels: Record<string, string> = {
  "product.create": "Створено товар", "product.edit": "Змінено товар", "product.status": "Змінено статус товару",
  "category.create": "Додано категорію", "variant.create": "Додано варіант", "variant.edit": "Оновлено дані варіанта",
  "image.upload": "Завантажено фото", "image.save": "Змінено опис фото", "image.cover": "Змінено обкладинку", "image.hide": "Приховано фото",
  "delivery.branch.verify": "Підтверджено відділення", "delivery.branch.disable": "Вимкнено відділення",
  "order.confirm": "Підтверджено замовлення", "order.dispatch": "Зареєстровано відправлення",
  "cod.collect": "Підтверджено стягнення", "cod.payout": "Зареєстровано виплату",
  "account.create": "Створено обліковий запис", "account.enable": "Увімкнено доступ", "account.disable": "Вимкнено доступ",
  "order.cancel": "Скасовано замовлення", "return.open": "Зареєстровано повернення", "return.inspect": "Збережено огляд повернення",
  "return.refund": "Записано повернення коштів",
  "content.draft": "Збережено чернетку", "content.publish": "Опубліковано сторінку", "content.hide": "Сторінку знято з публікації",
  "production.create": "Створено виробничу партію", "production.advance": "Оновлено виробничу партію",
  "expense.create": "Записано витрату", "expense.void": "Анульовано витрату",
  "promo.create": "Створено промокод", "promo.stop": "Вимкнено промокод",
  "inquiry.close": "Звернення опрацьовано",
  "checkout.enable": "Увімкнено приймання замовлень", "checkout.pause": "Призупинено приймання замовлень",
};
const dates = new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Kyiv" });
const size = 25;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string; scope?: string; target?: string }> }) {
  const { db } = await requireAdmin(true);
  const { page: pageParam, scope: scopeParam, target: targetParam } = await searchParams;
  const page = typeof pageParam === "string" && /^\d{1,4}$/.test(pageParam) ? Math.max(1, Number(pageParam)) : 1;
  const scope = typeof scopeParam === "string" && Object.hasOwn(scopes, scopeParam) ? scopeParam as keyof typeof scopes : "";
  const target = typeof targetParam === "string" ? targetParam.trim().slice(0, 70) : "";
  const targetKey = scope === "promo" ? promoCode(target) : (scope === "content" && isContentKey(target)) || (scope === "checkout" && target === "main") ? target :
    locationIdValid(target) ? target.toLowerCase() : null;
  const valid = !target || targetKey !== null;
  const records = valid ? await db.adminAudit.findMany({
    where: { action: scope ? { startsWith: `${scope}.` } : undefined, targetId: targetKey ?? undefined },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: size + 1,
    skip: (page - 1) * size,
    select: { id: true, action: true, targetId: true, createdAt: true, user: { select: { email: true } } },
  }) : [];
  const link = (number: number) => `/admin/audit?${new URLSearchParams({ page: String(number), scope, target })}`;
  return <main className="section shell">
    <h1>Журнал дій</h1>
    <form className="filters" action="/admin/audit">
      <label>Розділ<select name="scope" defaultValue={scope}><option value="">Усі розділи</option>
        {Object.entries(scopes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Ідентифікатор запису<input type="search" name="target" maxLength={70} defaultValue={target} /></label>
      <button className="primary">Знайти</button>
      <Link href="/admin/audit">Очистити фільтри</Link>
    </form>
    {!valid && <p role="alert">Перевірте ідентифікатор запису.</p>}
    {valid && !records.length && <p>Дій за цим запитом немає.</p>}
    {records.length > 0 && <div className="admin-table"><table>
      <caption>Записані дії адміністраторів</caption>
      <thead><tr><th scope="col">Дата</th><th scope="col">Дія</th><th scope="col">Хто виконав</th><th scope="col">Ідентифікатор</th></tr></thead>
      <tbody>{records.slice(0, size).map(row => <tr key={row.id}>
        <td><time dateTime={row.createdAt.toISOString()}>{dates.format(row.createdAt)}</time></td>
        <td>{Object.hasOwn(labels, row.action) ? labels[row.action] : "Інша зафіксована дія"}</td>
        <td>{row.user.email}</td>
        <td>{row.action.startsWith("order.") || row.action.startsWith("cod.") || row.action.startsWith("return.") ?
          <Link href={`/admin/orders?number=${encodeURIComponent(row.targetId)}`}>{row.targetId}</Link> : row.targetId}</td>
      </tr>)}</tbody>
    </table></div>}
    <nav aria-label="Сторінки журналу">
      {page > 1 && <Link href={link(page - 1)}>Попередня</Link>}
      {records.length > size && <Link href={link(page + 1)}>Наступна</Link>}
    </nav>
  </main>;
}
