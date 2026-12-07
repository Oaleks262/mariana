import Link from "next/link";
import { requireAdmin } from "../session";
import { addUser, toggleUser } from "./actions";

const issues: Record<string, string> = {
  invalid: "Перевірте адресу, роль і довжину пароля.",
  permission: "Для цієї дії потрібен доступ власника.",
  self: "Не можна вимкнути власний обліковий запис.",
  "last-owner": "У магазині має залишитися активний власник.",
  duplicate: "Обліковий запис із цією адресою вже є.",
};
const roles = { OWNER: "Власник", CONTENT: "Редактор" };
const limit = 30;

export default async function Users({ searchParams }: { searchParams: Promise<{ page?: string; saved?: string; issue?: string }> }) {
  const { db, admin } = await requireAdmin(true);
  const { page: value, saved, issue } = await searchParams;
  const page = typeof value === "string" && /^\d{1,4}$/.test(value) ? Math.max(1, Number(value)) : 1;
  const accounts = await db.adminUser.findMany({
    orderBy: { email: "asc" }, skip: (page - 1) * limit, take: limit + 1,
    select: { id: true, email: true, role: true, enabled: true },
  });
  return <main className="section shell">
    <h1>Користувачі панелі</h1>
    {saved === "1" && <p role="status">Зміни збережено.</p>}
    {typeof issue === "string" && Object.hasOwn(issues, issue) && <p role="alert">{issues[issue]}</p>}
    <section className="order-line">
      <h2>Додати обліковий запис</h2>
      <form className="filters" action={addUser}>
        <label>Електронна пошта<input type="email" name="email" maxLength={254} required /></label>
        <label>Роль<select name="role" defaultValue="CONTENT"><option value="CONTENT">Редактор</option><option value="OWNER">Власник</option></select></label>
        <label>Пароль<input type="password" autoComplete="new-password" name="password" minLength={14} maxLength={128} required /></label>
        <button className="primary">Створити обліковий запис</button>
      </form>
    </section>
    <div className="admin-table"><table>
      <caption>Доступ до адмінпанелі</caption>
      <thead><tr><th scope="col">Електронна пошта</th><th scope="col">Роль</th><th scope="col">Стан</th><th scope="col">Дія</th></tr></thead>
      <tbody>{accounts.slice(0, limit).map(account => <tr key={account.id}>
        <td>{account.email}</td><td>{roles[account.role]}</td><td>{account.enabled ? "Активний" : "Вимкнений"}</td>
        <td>{account.id === admin.id ? "Ваш запис" : <form action={toggleUser}>
          <input name="id" type="hidden" value={account.id} />
          <button className="text-button" name="enabled" value={account.enabled ? "0" : "1"}>
            {account.enabled ? "Вимкнути доступ" : "Увімкнути доступ"}
          </button>
        </form>}</td>
      </tr>)}</tbody>
    </table></div>
    <nav aria-label="Сторінки користувачів">
      {page > 1 && <Link href={`/admin/users?page=${page - 1}`}>Попередня</Link>}
      {accounts.length > limit && <Link href={`/admin/users?page=${page + 1}`}>Наступна</Link>}
    </nav>
  </main>;
}
