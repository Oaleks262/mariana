"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isStorePage } from "../../../domain/store-pages";
import { storePageCommand } from "../../../server/store-content";
import { requireAdmin } from "../session";

const read = (form: FormData, field: string) => {
  const value = form.get(field);
  return typeof value === "string" ? value : "";
};

export async function saveStorePage(form: FormData) {
  const operation = form.get("operation");
  const slug = form.get("slug");
  if ((slug !== "home" && !isStorePage(slug)) || (operation !== "draft" && operation !== "publish" && operation !== "hide")) redirect("/admin/content?issue=invalid");
  const { db, admin } = await requireAdmin(operation !== "draft");
  const result = await storePageCommand(db, admin.id, {
    slug, operation, version: read(form, "version"), title: read(form, "title"), body: read(form, "body"), heroProductSlug: read(form, "hero"),
  });
  if (result === "saved") {
    if (slug !== "home") revalidatePath(`/${slug}`);
    revalidatePath("/");
  }
  redirect(`/admin/content?${new URLSearchParams({ tab: slug, ...(result === "saved" ? { saved: "1" } : { issue: result }) })}`);
}
