import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { money } from "../../../domain/catalog";
import { getProduct, previewCatalog } from "../../../server/catalog";
import { MAX_QUANTITY } from "../../../domain/cart";
import { PAYMENT_LABEL_UK } from "../../../domain/payment";
import { changeCart } from "../../cart-actions";
import { changeWishlist } from "../../wishlist-actions";
import { readWishlist } from "../../wishlist-state";
import { publicMetadata, publicSiteOrigin } from "../../../server/seo";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  return publicMetadata(`${product?.name ?? "Товар"} — Vovkun Gypsum Studio`, `/product/${encodeURIComponent(slug)}`,
    product?.description.trim().slice(0, 160) || undefined, Boolean(product) && !previewCatalog);
}

export default async function Product({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();
  const wishlist = await readWishlist();
  const isSaved = wishlist.includes(slug);
  const origin = !previewCatalog ? publicSiteOrigin() : null;
  const structured = origin ? {
    "@context": "https://schema.org", "@type": "Product", name: product.name,
    ...(product.description ? { description: product.description } : {}),
    ...(product.images.length ? { image: product.images.map(image => `${origin}/api/media/${image.id}`) } : {}),
    offers: product.variants.map(variant => ({
      "@type": "Offer", priceCurrency: "UAH",
      price: `${Math.floor(variant.priceKopecks / 100)}.${String(variant.priceKopecks % 100).padStart(2, "0")}`,
      availability: variant.availableQuantity > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${origin}/product/${encodeURIComponent(slug)}`,
    })),
  } : null;

  return <main className="section shell">
    {structured && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} />}
    <p><Link href="/catalog">Каталог</Link> / <Link href={`/catalog/${product.category.slug}`}>{product.category.name}</Link></p>
    <div className="editorial">
      {product.images.length ? <div className="product-gallery" aria-label="Фото товару">
        {product.images.map((image, index) => <a key={image.id} href={`/api/media/${image.id}`} className="gallery-photo">
          <Image src={`/api/media/${image.id}${index ? "?size=thumb" : ""}`} alt={image.alt}
            width={image.width} height={image.height} preload={index === 0} unoptimized />
        </a>)}
      </div> : <div className="photo" aria-hidden="true" />}
      <div>{previewCatalog && <p className="eyebrow">Демонстраційний товар</p>}<h1>{product.name}</h1>
        {product.description && <p>{product.description}</p>}<p>{PAYMENT_LABEL_UK}</p>
        <form action={changeWishlist}>
          <input type="hidden" name="product" value={slug} />
          <button className="text-button" name="operation" value={isSaved ? "remove" : "add"}>
            {isSaved ? "Видалити з обраного" : "Додати в обране"}
          </button>
        </form>
        {product.variants.map(variant => <section key={variant.id} className="order-line">
          <h2>{variant.name}</h2>
          {variant.sku && <p>Артикул: {variant.sku}</p>}
          <p>{money(variant.priceKopecks)}</p>
          {variant.availableQuantity > 0 ? <form action={changeCart} className="filters purchase">
            <input type="hidden" name="slug" value={variant.id} />
            <input type="hidden" name="mode" value="add" />
            <label>Кількість<input name="quantity" type="number" min={1} max={Math.min(MAX_QUANTITY, variant.availableQuantity)} defaultValue={1} required /></label>
            <button className="primary">Додати в кошик</button>
          </form> : <p>Немає в наявності.</p>}
        </section>)}
      </div>
    </div>
  </main>;
}
