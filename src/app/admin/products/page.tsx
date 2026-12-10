import Link from "next/link";
import Image from "next/image";
import { money } from "../../../domain/catalog";
import { createProduct, createVariant, editProduct, editVariant, saveCategory, setProductStatus } from "../actions";
import { requireAdmin } from "../session";
import { editProductImage, uploadProductImage } from "../media-actions";
import { mediaStorageConfigured } from "../../../server/media-storage";

const statuses = { DRAFT: "Чернетка", PUBLISHED: "Опубліковано", ARCHIVED: "Архів" };
const formatInputAmount = (amount: number | null | undefined) => amount == null ? "" :
  `${Math.floor(amount / 100)},${String(amount % 100).padStart(2, "0")}`;

type VariantDetails = {
  costKopecks: number | null; packagingKopecks: number | null; packedLengthMm: number | null;
  packedWidthMm: number | null; packedHeightMm: number | null; packedWeightGrams: number | null;
};

function VariantDetailsFields({ variant }: { variant?: VariantDetails }) {
  return <fieldset className="filters">
    <legend>Собівартість та пакування</legend>
    <label>Собівартість, грн<input name="cost" inputMode="decimal" defaultValue={formatInputAmount(variant?.costKopecks)} /></label>
    <label>Вартість пакування, грн<input name="packagingCost" inputMode="decimal" defaultValue={formatInputAmount(variant?.packagingKopecks)} /></label>
    <label>Довжина упакованої одиниці, мм<input name="packedLengthMm" type="number" min="1" max="10000" defaultValue={variant?.packedLengthMm ?? ""} /></label>
    <label>Ширина упакованої одиниці, мм<input name="packedWidthMm" type="number" min="1" max="10000" defaultValue={variant?.packedWidthMm ?? ""} /></label>
    <label>Висота упакованої одиниці, мм<input name="packedHeightMm" type="number" min="1" max="10000" defaultValue={variant?.packedHeightMm ?? ""} /></label>
    <label>Вага упакованої одиниці, г<input name="packedWeightGrams" type="number" min="1" max="1000000" defaultValue={variant?.packedWeightGrams ?? ""} /></label>
    <p>Вкажіть усі три розміри й вагу разом або залиште ці поля порожніми.</p>
  </fieldset>;
}
const issues: Record<string, string> = {
  input: "Перевірте введені дані.",
  duplicate: "Така адреса або артикул уже існують.",
  variant: "Для публікації потрібен активний варіант.",
  stock: "Залишок уже змінився. Перевірте поточну кількість і повторіть дію.",
  permission: "Для цієї дії потрібен доступ власника.",
  "media-input": "Додайте статичне фото JPEG, PNG, WebP або AVIF до 5 МБ та його опис.",
  "media-limit": "Товар не знайдено або він уже має 12 фото.",
  "media-storage": "Сховище фото недоступне. Перевірте конфігурацію або спробуйте пізніше.",
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; saved?: string; issue?: string }> }) {
  const { db, admin } = await requireAdmin();
  const { q, page: rawPage, saved, issue } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 120) : "";
  const page = typeof rawPage === "string" && /^\d{1,4}$/.test(rawPage) ? Math.max(1, Number(rawPage)) : 1;
  const owner = admin.role === "OWNER";
  const mediaConfigured = mediaStorageConfigured();
  const [categories, records] = await Promise.all([
    db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.product.findMany({
      where: query ? { OR: [{ name: { contains: query, mode: "insensitive" } }, { variants: { some: { sku: query } } }] } : {},
      orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * 20, take: 21,
      select: {
        id: true, name: true, slug: true, description: true, status: true, categoryId: true,
        images: { where: { removedAt: null }, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, alt: true } },
        variants: { orderBy: { sku: "asc" }, select: {
          id: true, name: true, sku: true, priceKopecks: true, availableQuantity: true,
          ...(owner ? { costKopecks: true, packagingKopecks: true, packedLengthMm: true, packedWidthMm: true,
            packedHeightMm: true, packedWeightGrams: true } : {}),
        } },
      },
    }),
  ]);
  const categoryOptions = categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>);
  const pageLink = (nextPage: number) => `/admin/products?${new URLSearchParams({ q: query, page: String(nextPage) })}`;
  return <main className="section shell">
    <h1>Товари й категорії</h1>
    {saved === "1" && <p role="status">Зміни збережено.</p>}
    {typeof issue === "string" && Object.hasOwn(issues, issue) && <p role="alert">{issues[issue]}</p>}
    <section className="order-line">
      <h2>Нова категорія</h2>
      <form action={saveCategory} className="filters">
        <label>Назва<input name="name" maxLength={120} required /></label>
        <label>Адреса в каталозі<input name="slug" placeholder="dekor" maxLength={64} required /></label>
        <button className="primary">Додати категорію</button>
      </form>
    </section>
    {categories.length > 0 && <section className="order-line">
      <h2>Новий товар</h2>
      <form action={createProduct} className="filters">
        <label>Назва<input name="name" maxLength={180} required /></label>
        <label>Адреса товару<input name="slug" placeholder="nazva-tovaru" maxLength={64} required /></label>
        <label>Категорія<select name="categoryId" required>{categoryOptions}</select></label>
        <label>Опис<textarea name="description" maxLength={5000} /></label>
        <button className="primary">Створити чернетку</button>
      </form>
    </section>}
    <section className="section">
      <h2>Товари</h2>
      <form className="filters" action="/admin/products">
        <label>Пошук за назвою або точним артикулом<input type="search" name="q" defaultValue={query} maxLength={120} /></label>
        <button className="primary">Знайти</button>
      </form>
      {!records.length && <p>Товарів не знайдено.</p>}
      {records.slice(0, 20).map(product => <details className="order-line" key={product.id}>
        <summary>{product.name} · {statuses[product.status]} · {product.variants.length} вар.</summary>
        <form action={editProduct} className="filters">
          <input type="hidden" name="id" value={product.id} />
          <label>Назва<input name="name" defaultValue={product.name} maxLength={180} required /></label>
          <label>Категорія<select name="categoryId" defaultValue={product.categoryId} required>{categoryOptions}</select></label>
          <label>Опис<textarea name="description" defaultValue={product.description} maxLength={5000} /></label>
          <button className="primary">Зберегти товар</button>
        </form>
        <h3>Фото товару</h3>
        {!mediaConfigured && <p>Завантаження стане доступним після підключення сховища.</p>}
        {mediaConfigured && <form action={uploadProductImage} className="filters">
          <input type="hidden" name="productId" value={product.id} />
          <label>Фото до 5 МБ<input type="file" name="image" accept="image/jpeg,image/png,image/webp,image/avif" required /></label>
          <label>Опис для доступності<input name="alt" maxLength={180} required /></label>
          <button className="primary">Завантажити фото</button>
        </form>}
        {product.images.map((image, index) => <div key={image.id} className="order-line">
          <Image src={`/api/media/${image.id}?size=thumb`} alt={image.alt} width={120} height={120} className="admin-thumb" unoptimized />
          {index === 0 && <p>Обкладинка</p>}
          <form action={editProductImage} className="filters">
            <input type="hidden" name="id" value={image.id} />
            <label>Опис для доступності<input name="alt" maxLength={180} defaultValue={image.alt} required /></label>
            <button className="text-button" name="operation" value="save">Зберегти опис</button>
            {index > 0 && <button className="text-button" name="operation" value="cover">Зробити обкладинкою</button>}
            <button className="text-button" name="operation" value="hide">Приховати</button>
          </form>
        </div>)}
        {owner && <form action={setProductStatus} className="filters">
          <input type="hidden" name="id" value={product.id} />
          <label>Статус<select name="status" defaultValue={product.status}>
            {Object.entries(statuses).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select></label>
          <button className="primary">Змінити статус</button>
        </form>}
        {product.variants.map(variant => <section className="order-line" key={variant.id}>
          <h3>{variant.name} · {variant.sku}</h3>
          <p>{money(variant.priceKopecks)} · Доступно: {variant.availableQuantity}</p>
          {owner && <form action={editVariant} className="filters">
            <input type="hidden" name="id" value={variant.id} />
            <input type="hidden" name="expectedQuantity" value={variant.availableQuantity} />
            <label>Ціна, грн<input name="price" inputMode="decimal" defaultValue={formatInputAmount(variant.priceKopecks)} required /></label>
            <label>Доступний залишок<input name="availableQuantity" inputMode="numeric" defaultValue={variant.availableQuantity} required /></label>
            <VariantDetailsFields variant={variant} />
            <button className="primary">Зберегти варіант</button>
          </form>}
        </section>)}
        {owner && <form className="filters" action={createVariant}>
          <input type="hidden" name="productId" value={product.id} />
          <label>Назва варіанта<input name="name" maxLength={120} required /></label>
          <label>Артикул<input name="sku" maxLength={64} required /></label>
          <label>Ціна, грн<input name="price" inputMode="decimal" required /></label>
          <VariantDetailsFields />
          <button className="primary">Додати варіант</button>
        </form>}
      </details>)}
      <nav aria-label="Сторінки товарів">
        {page > 1 && <Link href={pageLink(page - 1)}>Попередня</Link>}
        {records.length > 20 && <Link href={pageLink(page + 1)}>Наступна</Link>}
      </nav>
    </section>
  </main>;
}
