import Link from "next/link";
import { isStorePage, storePages } from "../../../domain/store-pages";
import { storeBasics } from "../../../domain/store-content";
import { requireAdmin } from "../session";
import { saveStorePage } from "./actions";

const errors: Record<string, string> = {
  invalid: "Перевірте заголовок і текст сторінки.",
  permission: "Публікувати сторінку може власник.",
  conflict: "Сторінку вже змінили. Перевірте актуальну версію.",
};

export default async function Content({ searchParams }: { searchParams: Promise<{ tab?: string; saved?: string; issue?: string }> }) {
  const { db, admin } = await requireAdmin();
  const { tab, saved, issue } = await searchParams;
  const slug = tab === "home" || isStorePage(tab) ? tab : "home";
  const titles = { home: "Головна сторінка", ...storePages };
  const page = await db.storePage.findUnique({ where: { slug } });
  const initialBody = slug === "contacts" || slug === "returns" || slug === "delivery-payment" ? storeBasics[slug].body : "";
  const version = page?.updatedAt.toISOString() ?? "";
  return <main className="section shell">
    <h1>Сторінки сайту</h1>
    <nav aria-label="Сторінки сайту">{Object.entries(titles).map(([key, title]) =>
      <Link key={key} href={`/admin/content?tab=${key}`} aria-current={key === slug ? "page" : undefined}>{title}</Link>
    )}</nav>
    {saved === "1" && <p role="status">Зміни збережено.</p>}
    {typeof issue === "string" && Object.hasOwn(errors, issue) && <p role="alert">{errors[issue]}</p>}
    <section className="order-line">
      <h2>{titles[slug]}</h2>
      <p>{page?.publishedAt ? "Є опублікована версія." : "Сторінка ще не опублікована."}</p>
      <form action={saveStorePage} className="guest-form">
        <input type="hidden" name="slug" value={slug} /><input type="hidden" name="version" value={version} />
        <label>Заголовок<input name="title" minLength={3} maxLength={150} defaultValue={page?.draftTitle ?? titles[slug]} required /></label>
        <label>Текст сторінки<textarea name="body" rows={slug === "home" ? 4 : 12} maxLength={slug === "home" ? 400 : 20000} defaultValue={page?.draftBody ?? initialBody} required /></label>
        {slug === "home" && <label>Адреса товару для головного фото (частина після /product/)
          <input name="hero" maxLength={64} defaultValue={page?.draftHeroProductSlug ?? ""} />
        </label>}
        <button className="primary" name="operation" value="draft">Зберегти чернетку</button>
      </form>
      {page && admin.role === "OWNER" && <form action={saveStorePage} className="filters">
        <input type="hidden" name="slug" value={slug} /><input type="hidden" name="version" value={version} />
        <button className="primary" name="operation" value="publish">Опублікувати збережену чернетку</button>
        {page.publishedAt && <button className="text-button" name="operation" value="hide">Зняти з публікації</button>}
      </form>}
      {page?.publishedAt && <Link href={slug === "home" ? "/" : `/${slug}`}>Відкрити опубліковану сторінку</Link>}
    </section>
  </main>;
}
