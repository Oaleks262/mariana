import Link from "next/link";
import { notFound } from "next/navigation";
import { money } from "../../../domain/catalog";
import { getProduct, previewCatalog } from "../../../server/catalog";
import { MAX_QUANTITY } from "../../../domain/cart";
import { PAYMENT_LABEL_UK } from "../../../domain/payment";
import { changeWishlist } from "../../wishlist-actions";
import { readWishlist } from "../../wishlist-state";
import { publicMetadata, publicSiteOrigin } from "../../../server/seo";
import { stagingDemoEnabled } from "../../../server/staging-demo";
import { StoreFooter, StoreHeader } from "../../store-header";
import { ProductPurchase } from "./product-purchase";
import { ProductGallery } from "./product-gallery";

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
  const demo = previewCatalog || stagingDemoEnabled();
  const lead = product.variants[0];
  const price = product.variants.length > 1 ? `Від ${money(lead.priceKopecks)}` : money(lead.priceKopecks);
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

  return <><StoreHeader screen="product" /><main className="section shell product-page">
    {structured && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} />}
    <p className="breadcrumb product-breadcrumb"><Link href="/catalog">Каталог</Link> / <Link href={`/catalog/${product.category.slug}`}>{product.category.name}</Link></p>
    <div className="product-layout">
      {product.images.length ? <ProductGallery photos={product.images} demo={demo} /> : <div className="photo" aria-hidden="true" />}
      <div className="product-info"><div className="product-title">
        {demo && <span className="store-badge">Демо-товар</span>} <Link className="eyebrow" href={`/catalog/${product.category.slug}`}>{product.category.name}</Link>
        <h1>{product.name}</h1><p className="display-price">{price} <small>за одиницю</small></p>
      </div><p className="intro">{product.description}</p>
        {product.variants.map(variant => <section key={variant.id} className="product-variant">
          <dl className="product-specs">
            <div><dt>Варіант</dt><dd>{variant.name}</dd></div>
            {variant.sku && <div><dt>Артикул</dt><dd>{variant.sku}</dd></div>}
            <div><dt>Наявність</dt><dd>{variant.availableQuantity > 0 ? "У наявності" : "Немає в наявності"}</dd></div>
          </dl>
          {variant.availableQuantity > 0 && <ProductPurchase variantId={variant.id} unitPrice={variant.priceKopecks}
            max={Math.min(MAX_QUANTITY, variant.availableQuantity)} sticky={product.variants.length === 1} />}
        </section>)}
        <div className="cod-box"><strong>{PAYMENT_LABEL_UK}</strong><p>Доставка до відділення Нової пошти або Укрпошти. Вартість визначається за тарифом перевізника.</p></div>
        <form action={changeWishlist}><input type="hidden" name="product" value={slug} />
          <button className="text-button" name="operation" value={isSaved ? "remove" : "add"}>{isSaved ? "Видалити з обраного" : "Додати в обране"}</button>
        </form>
      </div>
    </div>
  </main><StoreFooter desktopOnly /></>;
}
