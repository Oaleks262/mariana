import Link from "next/link";
import { money } from "../../domain/catalog";
import { getWishlistProducts } from "../../server/catalog";
import { changeWishlist } from "../wishlist-actions";
import { readWishlist } from "../wishlist-state";

export default async function WishlistPage() {
  const slugs = await readWishlist();
  const products = new Map((await getWishlistProducts(slugs)).map(product => [product.slug, product]));
  return <main className="section shell">
    <nav aria-label="Навігація магазину"><Link href="/">Головна</Link><Link href="/catalog">Каталог</Link></nav>
    <h1>Обране</h1>
    {!slugs.length && <p>Ви ще не додали жодного товару.</p>}
    {slugs.map(slug => {
      const product = products.get(slug);
      return <article className="order-line" key={slug}>
        {product ? <>
          <h2><Link href={`/product/${slug}`}>{product.name}</Link></h2>
          <p>Від {money(product.kopecks)} · {product.available ? "Є в наявності" : "Немає в наявності"}</p>
          {product.available && <Link href={`/product/${slug}`}>Вибрати варіант і додати до кошика</Link>}
        </> : <p>Цей товар більше не доступний у каталозі.</p>}
        <form action={changeWishlist}>
          <input type="hidden" name="product" value={slug} />
          <button className="text-button" name="operation" value="remove">Видалити з обраного</button>
        </form>
      </article>;
    })}
  </main>;
}
