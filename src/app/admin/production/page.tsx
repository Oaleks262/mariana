import { randomUUID } from "node:crypto";
import Link from "next/link";
import { productionLabels, productionNext } from "../../../server/production";
import { requireAdmin } from "../session";
import { advanceTask, createTask } from "./actions";

const issues: Record<string, string> = {
  invalid: "Перевірте артикул, дату та кількість.",
  state: "Статус уже змінився. Перевірте актуальний стан завдання.",
  permission: "Для цієї дії потрібен доступ власника.",
  conflict: "Завдання вже збережено з іншими даними.",
};
const dates = new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium", timeZone: "UTC" });
const limit = 20;

export default async function Production({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; all?: string; saved?: string; issue?: string }> }) {
  const { db } = await requireAdmin(true);
  const { q, page: rawPage, all, saved, issue } = await searchParams;
  const page = typeof rawPage === "string" && /^\d{1,4}$/.test(rawPage) ? Math.max(1, Number(rawPage)) : 1;
  const sku = typeof q === "string" ? q.trim().slice(0, 64) : "";
  const tasks = await db.productionTask.findMany({
    where: {
      status: all === "1" ? undefined : { notIn: ["READY", "CANCELLED"] },
      variant: sku ? { sku: { contains: sku, mode: "insensitive" } } : undefined,
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    take: limit + 1, skip: (page - 1) * limit,
    include: { variant: { select: { sku: true, name: true, product: { select: { name: true } } } } },
  });
  const link = (number: number) => `/admin/production?${new URLSearchParams({ page: String(number), q: sku, all: all === "1" ? "1" : "" })}`;
  return <main className="section shell">
    <h1>Виробнича черга</h1>
    {saved === "1" && <p role="status">Зміни збережено.</p>}
    {typeof issue === "string" && Object.hasOwn(issues, issue) && <p role="alert">{issues[issue]}</p>}
    <section className="order-line">
      <h2>Нова партія для поповнення складу</h2>
      <form action={createTask} className="filters">
        <input type="hidden" name="id" value={randomUUID()} />
        <label>Точний артикул варіанта<input name="sku" maxLength={64} required /></label>
        <label>Кількість<input type="number" name="quantity" min={1} max={10000} required /></label>
        <label>Планова дата готовності<input type="date" name="due" /></label>
        <label>Примітка<input name="notes" maxLength={500} /></label>
        <button className="primary">Додати партію</button>
      </form>
    </section>
    <form action="/admin/production" className="filters">
      <label>Пошук за артикулом<input type="search" name="q" defaultValue={sku} maxLength={64} /></label>
      <label>Включно із завершеними<input type="checkbox" name="all" value="1" defaultChecked={all === "1"} /></label>
      <button className="primary">Знайти</button>
    </form>
    {!tasks.length && <p>Завдань за цим запитом немає.</p>}
    {tasks.slice(0, limit).map(task => <article className="order-line" key={task.id}>
      <h2>{task.variant.product.name} · {task.variant.name}</h2>
      <p>{task.variant.sku} · {productionLabels[task.status]} · План: {task.quantity} шт.</p>
      {task.dueDate && <p>Планова дата: {dates.format(task.dueDate)}</p>}
      {task.notes && <p>{task.notes}</p>}
      {task.accepted !== null && <p>Придатно: {task.accepted} · Відбраковано: {task.quantity - task.accepted}</p>}
      {productionNext[task.status].map(next => <form action={advanceTask} className="filters" key={next}>
        <input type="hidden" name="id" value={task.id} /><input type="hidden" name="previous" value={task.status} />
        <input type="hidden" name="next" value={next} />
        {next === "READY" && <label>Придатні одиниці після огляду<input type="number" name="accepted" min={0} max={task.quantity} required /></label>}
        <button className={next === "CANCELLED" ? "text-button" : "primary"}>{next === "READY" ? "Завершити й оприбуткувати" : productionLabels[next]}</button>
      </form>)}
    </article>)}
    <nav aria-label="Сторінки виробничої черги">
      {page > 1 && <Link href={link(page - 1)}>Попередня</Link>}
      {tasks.length > limit && <Link href={link(page + 1)}>Наступна</Link>}
    </nav>
  </main>;
}
