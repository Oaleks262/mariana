"use client";

import Image from "next/image";
import { useState } from "react";
import { productMediaUrl } from "../../../domain/product-media";

type Photo = { id: string; alt: string; width: number; height: number };

export function ProductGallery({ photos, demo }: { photos: Photo[]; demo: boolean }) {
  const [selected, setSelected] = useState(0);
  const photo = photos[selected] ?? photos[0];
  const url = productMediaUrl(photo.id);
  return <div className="product-images" aria-label="Фото товару">
    <a href={url} className="photo catalog-photo product-hero-image" aria-label="Відкрити велике фото">
      <Image src={url} alt={photo.alt} fill preload={selected === 0} unoptimized />
      {demo && <span className="image-badge">Демо-фото</span>}
    </a>
    {photos.length > 1 && <div className="product-thumbnails">{photos.map((image, index) => <button key={image.id}
      type="button" aria-pressed={index === selected} aria-label={`Фото ${index + 1}`}
      onClick={() => setSelected(index)}><Image src={productMediaUrl(image.id, true)} alt="" width={96} height={72} unoptimized /></button>)}</div>}
  </div>;
}
