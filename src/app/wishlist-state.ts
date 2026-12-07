import { cookies } from "next/headers";

export const WISHLIST_COOKIE = "vovkun_wishlist";
export const WISHLIST_LIMIT = 40;
export const validProductSlug = (slug: unknown): slug is string =>
  typeof slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 64;

export async function readWishlist() {
  const raw = (await cookies()).get(WISHLIST_COOKIE)?.value ?? "";
  return [...new Set(raw.split(",").filter(validProductSlug))].slice(0, WISHLIST_LIMIT);
}
