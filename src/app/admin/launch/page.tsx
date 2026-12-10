import Link from "next/link";
import { storePages } from "../../../domain/store-pages";
import { carrierNames } from "../../../domain/branch-list";
import { checkoutSecret } from "../../../server/checkout";
import { stagingDemoEnabled } from "../../../server/staging-demo";
import { launchDocumentSlugs, loadStoreLaunch } from "../../../server/store-launch";
import { requireAdmin } from "../session";
import { saveLaunchState } from "./actions";

const issues: Record<string, string> = {
  configuration: "Потрібне первинне налаштування робочого середовища.",
  invalid: "Перевірте дані та підтвердьте, що документи готові до запуску.",
  permission: "Керувати прийманням замовлень може лише власник.",
  incomplete: "Заповніть документи, опублікуйте товар із залишком і підтвердьте відділення з післяплатою.",
  changed: "Опубліковані документи вже змінилися. Перегляньте їх і підтвердьте нову версію.",
};

export default async function Launch({ searchParams }: { searchParams: Promise<{ saved?: string; issue?: string }> }) {
  const { db } = await requireAdmin(true);
  const [{ saved, issue }, state] = await Promise.all([searchParams, loadStoreLaunch(db)]);
  const ownerMode = process.env.STORE_CHECKOUT_MODE === "owner";
  const available = ownerMode && process.env.STORE_CHECKOUT_ENABLED === "1" && Boolean(checkoutSecret()) && !stagingDemoEnabled();
  const branches = state.locations.reduce((total, row) => total + row._count._all, 0);
  const pausedForChanges = state.launch?.checkoutEnabled && !state.active;

  return <main className="section shell">
    <h1>Готовність до запуску</h1>
    {saved === "enable" && <p role="status">Приймання замовлень увімкнено.</p>}
    {saved === "pause" && <p role="status">Приймання замовлень призупинено.</p>}
    {typeof issue === "string" && Object.hasOwn(issues, issue) && <p role="alert">{issues[issue]}</p>}
    <section className="order-line">
      <h2>Приймання замовлень</h2>
      <p><strong>{!available ? "Очікує налаштування робочого середовища" : state.active
        ? "Увімкнено · оплата при отриманні" : pausedForChanges ? "Призупинено після зміни документів" : "Вимкнено"}</strong></p>
      {!available && <p>На сервері потрібно один раз дозволити керування оформленням з адмінки. У деморежимі реальні продажі вимкнені.</p>}
      {state.launch?.checkoutEnabled && ownerMode && <form action={saveLaunchState}>
        <button className="text-button" name="operation" value="pause">Призупинити приймання замовлень</button>
      </form>}
      {available && !state.active && state.ready && state.version && <form action={saveLaunchState} className="guest-form">
        <input type="hidden" name="version" value={state.version} />
        <label className="terms-checkbox"><input type="checkbox" name="approved" required />
          <span>Підтверджую, що опубліковані документи актуальні, а магазин готовий приймати замовлення.</span>
        </label>
        <button type="submit" className="primary" name="operation" value="enable">Увімкнути приймання замовлень</button>
      </form>}
    </section>
    <section className="order-line">
      <h2>Документи й контакти</h2>
      <p>Внесіть реквізити та контакти продавця, умови доставки, післяплати й повернення. Збережіть чернетки та опублікуйте погоджені тексти.</p>
      <ul>{launchDocumentSlugs.map(slug => <li key={slug}>
        <Link href={`/admin/content?tab=${slug}`}>{storePages[slug]}</Link>
        {state.missing.includes(slug) ? " · потрібно опублікувати" : " · опубліковано"}
      </li>)}</ul>
      <p>Зміна опублікованих умов призупинить оформлення, доки власник не підтвердить оновлену версію.</p>
    </section>
    <section className="order-line">
      <h2>Асортимент і відправлення</h2>
      <p><Link href="/admin/products">Товари й категорії</Link> · опублікованих товарів із ціною та залишком {state.products}</p>
      {state.unpackedVariants > 0 && <p>Варіантів із залишком без ваги й габаритів пакування {state.unpackedVariants}</p>}
      <p><Link href="/admin/delivery">Відділення з післяплатою</Link> · підтверджено {branches}</p>
      {branches > 0 && <ul>{state.locations.map(row => <li key={row.carrier}>{carrierNames[row.carrier]} · {row._count._all}</li>)}</ul>}
    </section>
  </main>;
}
