import { cookies } from "next/headers";
import { parseCart } from "../domain/cart";
import { getCartProducts } from "../server/catalog";

export const CART_COOKIE = "vovkun_preview_cart";

export async function readCart() {
  return parseCart((await cookies()).get(CART_COOKIE)?.value, true);
}

export async function readCartLines() {
  const cart = await readCart();
  const products = await getCartProducts(Object.keys(cart));
  return products.map(product => ({
    ...product, quantity: cart[product.id], lineTotal: product.kopecks * cart[product.id],
  }));
}
