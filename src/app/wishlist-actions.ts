"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getProduct } from "../server/catalog";
import { readWishlist, validProductSlug, WISHLIST_COOKIE, WISHLIST_LIMIT } from "./wishlist-state";

export async function changeWishlist(form: FormData) {
  const slug = form.get("product");
  if (!validProductSlug(slug)) return;

  const selected = new Set(await readWishlist());
  if (form.get("operation") === "remove") selected.delete(slug);
  else if (selected.size < WISHLIST_LIMIT && await getProduct(slug)) selected.add(slug);

  (await cookies()).set(WISHLIST_COOKIE, [...selected].join(","), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  revalidatePath("/wishlist");
  revalidatePath(`/product/${slug}`);
}
