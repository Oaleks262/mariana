import Link from "next/link";
import { carrierNames } from "../../../server/delivery-directory";
import { BRANCH_LIST_LIMIT, branchListHeader } from "../../../domain/branch-list";
import { requireAdmin } from "../session";
import { disableBranch, importBranches, verifyBranch } from "./actions";

const pageSize = 20;
const displayDate = new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", dateStyle: "medium", timeStyle: "short" });

function VerificationDays() {
  return <label>Строк підтвердження<select name="verificationDays" defaultValue="1">
    <option value="1">1 день</option><option value="7">7 днів</option><option value="30">30 днів</option>
  </select></label>;
}

export default async function DeliveryAdmin({ searchParams }: { searchParams: Promise<{ saved?: string; issue?: string; page?: string; line?: string; imported?: string }> }) {
  const { db } = await requireAdmin(true);
  const { saved, issue, page: rawPage, line, imported } = await searchParams;
  const row = typeof line === "string" && /^[1-9]\d{0,4}$/.test(line) ? ` Рядок ${line}.` : "";
  const page = typeof rawPage === "string" && /^\d{1,4}$/.test(rawPage) ? Math.max(1, Number(rawPage)) : 1;
  const branches = await db.shippingLocation.findMany({
    where: { verifiedById: { not: null } },
    orderBy: [{ verifiedUntil: "desc" }, { id: "asc" }],
    take: pageSize + 1, skip: (page - 1) * pageSize,
  });
  const now = new Date();
  return <main className="section shell">
    <h1>Довідник доставки</h1>
    <p>Резервний довідник відділень. Вибирайте строк, на який перевірено умови післяплати, і поновлюйте записи у разі змін.</p>
    {saved === "1" && <p role="status">Зміни збережено.</p>}
    {typeof imported === "string" && /^[1-9]\d{0,2}$/.test(imported) && <p role="status">Відділень збережено: {imported}.</p>}
    {issue === "1" && <p role="alert">Не вдалося зберегти зміни. Перевірте дані та підтвердження післяплати.</p>}
    {issue === "format" && <p role="alert">Перевірте заголовок і чотири колонки таблиці.{row} Список не збережено.</p>}
    {issue === "duplicate" && <p role="alert">У списку повторюється ідентифікатор відділення.{row} Список не збережено.</p>}
    {issue === "limit" && <p role="alert">Вставте не більше {BRANCH_LIST_LIMIT} відділень за один раз. Список не збережено.</p>}
    <section className="order-line">
      <h2>Внести список відділень</h2>
      <p id="branch-list-hint">Скопіюйте з таблиці до {BRANCH_LIST_LIMIT} рядків одного перевізника разом із заголовком. Колонки за порядком: Ідентифікатор, Населений пункт, Номер, Адреса. Номер можна залишити порожнім.</p>
      <form action={importBranches} className="guest-form">
        <label>Перевізник<select name="carrier" required>
          {Object.entries(carrierNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Список відділень<textarea name="list" rows={6} aria-describedby="branch-list-hint" placeholder={branchListHeader} maxLength={64000} required /></label>
        <label>Джерело підтвердження<input name="evidence" minLength={8} maxLength={300} required /></label>
        <VerificationDays />
        <label className="terms-checkbox"><input name="confirmed" type="checkbox" required />
          <span>Перевізник підтвердив післяплату за договором магазину для всіх відділень цього списку.</span>
        </label>
        <button className="primary">Зберегти список</button>
      </form>
    </section>
    <section className="order-line">
      <h2>Підтвердити або оновити відділення</h2>
      <form action={verifyBranch} className="filters">
        <label>Перевізник<select name="carrier" required>
          {Object.entries(carrierNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Офіційний ідентифікатор<input name="reference" maxLength={80} required /></label>
        <label>Населений пункт<input name="settlement" minLength={2} maxLength={120} required /></label>
        <label>Номер відділення<input name="branchNumber" inputMode="numeric" maxLength={12} /></label>
        <label>Адреса відділення<input name="address" minLength={4} maxLength={240} required /></label>
        <label>Джерело підтвердження<input name="evidence" minLength={8} maxLength={300} required /></label>
        <VerificationDays />
        <label>Перевізник підтвердив післяплату за договором магазину
          <input name="confirmed" type="checkbox" required />
        </label>
        <button className="primary">Підтвердити відділення</button>
      </form>
    </section>
    <section className="section">
      <h2>Внесені відділення</h2>
      {!branches.length && <p>У довіднику поки немає відділень.</p>}
      {branches.slice(0, pageSize).map(branch => <article key={branch.id} className="order-line">
        <h3>{branch.settlement} · {branch.branchNumber && `№${branch.branchNumber} · `}{branch.address}</h3>
        <p>{carrierNames[branch.carrier]} · {branch.providerReference}</p>
        <p>{!branch.enabled ? "Вимкнено" : branch.verifiedUntil <= now ? "Строк підтвердження минув" : `Підтверджено до ${displayDate.format(branch.verifiedUntil)}`}</p>
        {branch.enabled && <form action={disableBranch}>
          <input name="id" type="hidden" value={branch.id} />
          <button className="text-button">Вимкнути</button>
        </form>}
      </article>)}
      <nav aria-label="Сторінки довідника">
        {page > 1 && <Link href={`/admin/delivery?page=${page - 1}`}>Попередня</Link>}
        {branches.length > pageSize && <Link href={`/admin/delivery?page=${page + 1}`}>Наступна</Link>}
      </nav>
    </section>
  </main>;
}
