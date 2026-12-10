import Image from "next/image";
import Link from "next/link";
import { money } from "../domain/catalog";
import { productMediaUrl } from "../domain/product-media";

export function ProductCard({ product }: { product: { slug: string; name: string; category: string; kopecks: number; cover: { id: string; alt: string } | null } }) {
  return <article className="product-card">
    {product.cover ? <Link href={`/product/${product.slug}`} className="photo catalog-photo" aria-label={`Фото товару ${product.name}`}>
      <Image src={productMediaUrl(product.cover.id, true)} alt={product.cover.alt} fill unoptimized />
    </Link> : <div className="photo" aria-hidden="true" />}
    <div className="card-copy"><p className="eyebrow">{product.category}</p>
      <h3><Link href={`/product/${product.slug}`}>{product.name}</Link></h3>
      <strong>{money(product.kopecks)}</strong>
    </div>
  </article>;
}
