"use server";

import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "./session";

const slugFormat = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuidFormat = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
};
const integer = (form: FormData, name: string, max: number) => {
  const value = text(form, name);
  const parsed = /^\d{1,10}$/.test(value) ? Number(value) : NaN;
  return parsed <= max ? parsed : NaN;
};
function priceInKopecks(form: FormData) {
  const price = text(form, "price");
  if (!/^\d{1,8}(?:[,.]\d{1,2})?$/.test(price)) return NaN;
  const [hryvnias, fractional = ""] = price.split(/[,.]/);
  const kopecks = Number(hryvnias) * 100 + Number(fractional.padEnd(2, "0"));
  return kopecks <= 2_000_000_000 ? kopecks : NaN;
}
const bad = () => redirect("/admin/products?issue=input");

async function write(command: () => Promise<unknown>) {
  try {
    await command();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") redirect("/admin/products?issue=duplicate");
      if (["P2003", "P2025"].includes(error.code)) return bad();
    }
    throw error;
  }
  revalidatePath("/admin/products");
  revalidatePath("/catalog", "layout");
  redirect("/admin/products?saved=1");
}

export async function saveCategory(form: FormData) {
  const { db, admin } = await requireAdmin();
  const name = text(form, "name");
  const slug = text(form, "slug");
  if (!name || name.length > 120 || slug.length > 64 || !slugFormat.test(slug)) return bad();
  await write(() => db.$transaction(async tx => {
    const category = await tx.category.create({ data: { name, slug } });
    await tx.adminAudit.create({ data: { userId: admin.id, action: "category.create", targetId: category.id, changes: { name, slug } } });
  }));
}

export async function createProduct(form: FormData) {
  const { db, admin } = await requireAdmin();
  const name = text(form, "name");
  const slug = text(form, "slug");
  const description = text(form, "description");
  const categoryId = text(form, "categoryId");
  if (!name || name.length > 180 || description.length > 5000 || slug.length > 64 ||
      !slugFormat.test(slug) || !uuidFormat.test(categoryId)) return bad();
  await write(() => db.$transaction(async tx => {
    const product = await tx.product.create({ data: { name, slug, description, categoryId } });
    await tx.adminAudit.create({ data: { userId: admin.id, action: "product.create", targetId: product.id, changes: { name, slug } } });
  }));
}

export async function editProduct(form: FormData) {
  const { db, admin } = await requireAdmin();
  const id = text(form, "id");
  const name = text(form, "name");
  const description = text(form, "description");
  const categoryId = text(form, "categoryId");
  if (!uuidFormat.test(id) || !uuidFormat.test(categoryId) || !name || name.length > 180 || description.length > 5000) return bad();
  await write(() => db.$transaction(async tx => {
    const data = { name, description, categoryId };
    await tx.product.update({ where: { id }, data });
    await tx.adminAudit.create({ data: { userId: admin.id, action: "product.edit", targetId: id, changes: data } });
  }));
}

export async function setProductStatus(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const id = text(form, "id");
  const status = text(form, "status");
  if (!uuidFormat.test(id) || (status !== "PUBLISHED" && status !== "ARCHIVED" && status !== "DRAFT")) return bad();
  let changed = false;
  await db.$transaction(async tx => {
    const result = await tx.product.updateMany({
      where: { id, ...(status === "PUBLISHED" ? { variants: { some: { active: true } } } : {}) },
      data: { status },
    });
    if (!result.count) return;
    changed = true;
    await tx.adminAudit.create({ data: { userId: admin.id, action: "product.status", targetId: id, changes: { status } } });
  });
  redirect(changed ? "/admin/products?saved=1" : "/admin/products?issue=variant");
}

export async function createVariant(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const productId = text(form, "productId");
  const sku = text(form, "sku");
  const name = text(form, "name");
  const priceKopecks = priceInKopecks(form);
  if (!uuidFormat.test(productId) || !sku || sku.length > 64 || !name || name.length > 120 || !priceKopecks) return bad();
  await write(() => db.$transaction(async tx => {
    const variant = await tx.productVariant.create({ data: { productId, sku, name, priceKopecks } });
    await tx.adminAudit.create({ data: { userId: admin.id, action: "variant.create", targetId: variant.id, changes: { sku, priceKopecks } } });
  }));
}

export async function editVariant(form: FormData) {
  const { db, admin } = await requireAdmin(true);
  const id = text(form, "id");
  const expectedQuantity = integer(form, "expectedQuantity", 2_147_483_647);
  const availableQuantity = integer(form, "availableQuantity", 2_147_483_647);
  const priceKopecks = priceInKopecks(form);
  if (!uuidFormat.test(id) || !Number.isInteger(expectedQuantity) || !Number.isInteger(availableQuantity) || !priceKopecks) return bad();
  const updated = await db.$transaction(async tx => {
    const rows = await tx.productVariant.updateMany({
      where: { id, availableQuantity: expectedQuantity }, data: { availableQuantity, priceKopecks },
    });
    if (rows.count !== 1) return false;
    await tx.adminAudit.create({
      data: { userId: admin.id, action: "variant.edit", targetId: id, changes: { expectedQuantity, availableQuantity, priceKopecks } },
    });
    return true;
  });
  redirect(updated ? "/admin/products?saved=1" : "/admin/products?issue=stock");
}
