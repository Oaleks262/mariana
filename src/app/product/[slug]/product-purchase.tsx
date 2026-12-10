"use client";

import { useState } from "react";
import { money } from "../../../domain/catalog";
import { changeCart } from "../../cart-actions";
import { QuantityField } from "../../quantity-field";

export function ProductPurchase({ variantId, unitPrice, max, sticky }: { variantId: string; unitPrice: number; max: number; sticky: boolean }) {
  const [quantity, setQuantity] = useState<number | null>(1);
  return <form action={changeCart} className={sticky ? "product-form product-form-sticky" : "product-form"}>
    <input type="hidden" name="slug" value={variantId} />
    <input type="hidden" name="mode" value="add" />
    <QuantityField max={max} onQuantityChange={setQuantity} />
    <div className="product-cta">
      <span><small>Разом</small><strong aria-live="polite">{quantity === null ? "—" : money(unitPrice * quantity)}</strong></span>
      <button className="primary" disabled={quantity === null}>Додати в кошик</button>
    </div>
  </form>;
}
