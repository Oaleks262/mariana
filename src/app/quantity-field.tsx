"use client";

import { useId, useState } from "react";

export function QuantityField({ initial = 1, max, onQuantityChange }: { initial?: number; max: number; onQuantityChange?: (quantity: number | null) => void }) {
  const id = useId();
  const [quantity, setQuantity] = useState(String(initial));
  const current = Number(quantity) || 1;
  function changeQuantity(value: string) {
    setQuantity(value);
    const number = Number(value);
    onQuantityChange?.(Number.isInteger(number) && number >= 1 && number <= max ? number : null);
  }
  return <div className="quantity-field">
    <label htmlFor={id}>Кількість</label>
    <div className="quantity-stepper">
      <button type="button" aria-label="Зменшити кількість" onClick={() => changeQuantity(String(Math.max(1, current - 1)))} disabled={current <= 1}>−</button>
      <input id={id} name="quantity" type="number" min={1} max={max} value={quantity} required onChange={event => changeQuantity(event.target.value)} />
      <button type="button" aria-label="Збільшити кількість" onClick={() => changeQuantity(String(Math.min(max, current + 1)))} disabled={current >= max}>+</button>
    </div>
  </div>;
}
