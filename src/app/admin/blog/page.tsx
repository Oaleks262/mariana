import Link from "next/link";
import { isArticleSlug } from "../../../domain/store-pages";
import { requireAdmin } from "../session";
import { saveArticle } from "./actions";

const size = 25;
const issues: Record<string, string> = {
  invalid: "Перевірте адресу, заголовок і текст статті.",
  permission: "Публікувати статтю може власник.",
  conflict: "Стаття за цією адресою вже існує або її чернетку змінили.",
};

export default async function AdminBlog({ searchParams }: { searchParams: Promise<{ article?: string; saved?: string; issue?: string; page?: string }> }) {
  const { db, admin } = await requireAdmin();
  const { article, saved, issue, page: rawPage } = await searchParams;
  const page = typeof rawPage === "string" && /^\d{1,4}$/.test(rawPage) ? Math.max(1, Number(rawPage)) : 1;
  const selected = isArticleSlug(article) ? await db.storePage.findUnique({ where: { slug: `blog/${article}` } }) : null;
  const records = await db.storePage.findMany({
    where: { slug: { startsWith: "blog/" } }, orderBy: [{ updatedAt: "desc" }, { slug: "asc" }],
    skip: (page - 1) * size, take: size + 1,
    select: { slug: true, draftTitle: true, publishedAt: true },
  });
  const slug = selected?.slug.slice(5);
  const version = selected?.updatedAt.toISOString() ?? "";
  return <main className="section shell">
    <h1>Статті блогу</h1>
    {saved === "1" && <p role="status">Зміни збережено.</p>}
    {typeof issue === "string" && Object.hasOwn(issues, issue) && <p role="alert">{issues[issue]}</p>}
    <section className="order-line">
      <h2>{selected ? `Редагування: ${selected.draftTitle}` : "Нова стаття"}</h2>
      {selected && <p><Link href="/admin/blog">Створити іншу статтю</Link></p>}
      <form action={saveArticle} className="guest-form">
        <input type="hidden" name="version" value={version} />
        {slug ? <input type="hidden" name="slug" value={slug} /> :
          <label>Адреса статті<input name="slug" maxLength={64} placeholder="nazva-statti" required /></label>}
        <label>Заголовок<input name="title" defaultValue={selected?.draftTitle} minLength={3} maxLength={150} required /></label>
        <label>Текст<textarea name="body" defaultValue={selected?.draftBody} rows={10} maxLength={20_000} required /></label>
        <button className="primary" name="operation" value="draft">Зберегти чернетку</button>
      </form>
      {slug && admin.role === "OWNER" && <form action={saveArticle} className="filters">
        <input type="hidden" name="slug" value={slug} /><input type="hidden" name="version" value={version} />
        <button className="primary" name="operation" value="publish">Опублікувати збережену чернетку</button>
        {selected?.publishedAt && <button className="text-button" name="operation" value="hide">Зняти з публікації</button>}
      </form>}
    </section>
    <section className="section">
      <h2>Усі статті</h2>
      {!records.length && <p>Статей ще немає.</p>}
      {records.length > 0 && <ul>{records.slice(0, size).map(record => <li key={record.slug}>
        <Link href={`/admin/blog?article=${encodeURIComponent(record.slug.slice(5))}`}>{record.draftTitle}</Link>
        {" · "}{record.publishedAt ? "Опубліковано" : "Чернетка"}
      </li>)}</ul>}
      <nav aria-label="Сторінки списку статей">
        {page > 1 && <Link href={`/admin/blog?page=${page - 1}`}>Попередня</Link>}
        {records.length > size && <Link href={`/admin/blog?page=${page + 1}`}>Наступна</Link>}
      </nav>
    </section>
  </main>;
}
