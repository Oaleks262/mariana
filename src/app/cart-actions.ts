"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCartProducts } from "../server/catalog";
import { MAX_QUANTITY, parseCart } from "../domain/cart";
import { CART_COOKIE } from "./storefront-cart";

export async function changeCart(data: FormData) {
  const id = data.get("slug");
  const quantityField = data.get("quantity");
  const quantity = typeof quantityField === "string" && /^\d+$/.test(quantityField) ? Number(quantityField) : NaN;
  const mode = data.get("mode");
  if (typeof id !== "string" || !Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) redirect("/catalog");

  const jar = await cookies();
  const cart = parseCart(jar.get(CART_COOKIE)?.value, true);
  if (quantity === 0 && mode !== "add") delete cart[id];
  else {
    const [product] = await getCartProducts([id]);
    if (!product) redirect("/cart?issue=stock");
    const requested = mode === "add" ? (cart[id] ?? 0) + quantity : quantity;
    if (requested < 1 || requested > Math.min(MAX_QUANTITY, product.availableQuantity)) redirect("/cart?issue=stock");
    if (!(id in cart) && Object.keys(cart).length >= 50) redirect("/cart?issue=limit");
    cart[id] = requested;
  }

  jar.set(CART_COOKIE, JSON.stringify(cart), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/cart");
}
