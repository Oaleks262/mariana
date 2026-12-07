"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isArticleSlug } from "../../../domain/store-pages";
import { storePageCommand } from "../../../server/store-content";
import { requireAdmin } from "../session";

const read = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

export async function saveArticle(form: FormData) {
  const slug = read(form, "slug").trim();
  const operation = form.get("operation");
  if (!isArticleSlug(slug) || (operation !== "draft" && operation !== "publish" && operation !== "hide")) redirect("/admin/blog?issue=invalid");
  const { db, admin } = await requireAdmin(operation !== "draft");
  const result = await storePageCommand(db, admin.id, {
    slug: `blog/${slug}`, operation, title: read(form, "title"), body: read(form, "body"), version: read(form, "version"),
  });
  if (result === "saved") {
    revalidatePath("/blog");
    revalidatePath(`/blog/${slug}`);
  }
  redirect(`/admin/blog?${new URLSearchParams({ article: slug, ...(result === "saved" ? { saved: "1" } : { issue: result }) })}`);
}
