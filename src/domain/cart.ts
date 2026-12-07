import { products } from "./catalog.ts";

export const MAX_QUANTITY = 20;
export type Cart = Record<string, number>;

export function parseCart(raw: string | undefined, allowVariantIds = false): Cart {
  if (!raw || raw.length > 3800) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const validKey = (key: string) => products.some(product => product.slug === key) ||
      (allowVariantIds && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(key));
    return Object.fromEntries(Object.entries(value).filter(([key, quantity]) =>
      validKey(key) && typeof quantity === "number" && Number.isInteger(quantity) && quantity > 0 && quantity <= MAX_QUANTITY
    ).slice(0, 50));
  } catch {
    return {};
  }
}

export function cartLines(cart: Cart) {
  return products.flatMap(product => {
    const quantity = cart[product.slug];
    return quantity ? [{ ...product, quantity, lineTotal: product.kopecks * quantity }] : [];
  });
}
