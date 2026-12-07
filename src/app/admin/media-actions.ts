"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { prepareProductImage, MAX_UPLOAD_BYTES } from "../../server/image-processing";
import { getMediaStorage } from "../../server/media-storage";
import { requireAdmin } from "./session";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const maxImages = 12;

export async function uploadProductImage(form: FormData) {
  const { db, admin } = await requireAdmin();
  const productId = form.get("productId");
  const description = form.get("alt");
  const file = form.get("image");
  if (typeof productId !== "string" || !uuid.test(productId) || typeof description !== "string" ||
      !description.trim() || description.trim().length > 180 || !(file instanceof File) ||
      !file.size || file.size > MAX_UPLOAD_BYTES) redirect("/admin/products?issue=media-input");
  const storage = getMediaStorage();
  if (!storage) redirect("/admin/products?issue=media-storage");
  const alt = description.trim();
  const product = await db.product.findUnique({
    where: { id: productId }, select: { _count: { select: { images: { where: { removedAt: null } } } } },
  });
  if (!product || product._count.images >= maxImages) redirect("/admin/products?issue=media-limit");
  const processed = await prepareProductImage(new Uint8Array(await file.arrayBuffer())).catch(() => null);
  if (!processed) redirect("/admin/products?issue=media-input");

  const id = randomUUID();
  let stored = false;
  try {
    await storage.put(id, "full", processed.full);
    await storage.put(id, "thumb", processed.thumb);
    stored = await db.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${productId}, 1))`;
      const stats = await tx.productImage.aggregate({
        where: { productId, removedAt: null }, _count: true, _max: { position: true },
      });
      if (stats._count >= maxImages) return false;
      await tx.productImage.create({
        data: { id, productId, alt, position: (stats._max.position ?? 0) + 1, width: processed.width, height: processed.height },
      });
      await tx.adminAudit.create({ data: { userId: admin.id, action: "image.upload", targetId: id, changes: { productId } } });
      return true;
    });
  } catch {
    // An ambiguous database commit must not lead to deleting a referenced object.
    const exists = await db.productImage.findUnique({ where: { id }, select: { id: true } }).catch(() => undefined);
    if (exists === null) await Promise.allSettled([storage.remove(id, "thumb"), storage.remove(id, "full")]);
    redirect(exists ? "/admin/products?saved=1" : "/admin/products?issue=media-storage");
  }

  if (!stored) {
    await Promise.allSettled([storage.remove(id, "thumb"), storage.remove(id, "full")]);
    redirect("/admin/products?issue=media-limit");
  }
  redirect("/admin/products?saved=1");
}

export async function editProductImage(form: FormData) {
  const { db, admin } = await requireAdmin();
  const id = form.get("id");
  const operation = form.get("operation");
  const description = form.get("alt");
  if (typeof id !== "string" || !uuid.test(id) || typeof description !== "string" ||
      !description.trim() || description.trim().length > 180 ||
      (operation !== "save" && operation !== "cover" && operation !== "hide")) redirect("/admin/products?issue=media-input");

  await db.$transaction(async tx => {
    const image = await tx.productImage.findFirst({ where: { id, removedAt: null }, select: { productId: true } });
    if (!image) return;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${image.productId}, 1))`;
    const aggregate = operation === "cover" ? await tx.productImage.aggregate({
      where: { productId: image.productId, removedAt: null }, _min: { position: true },
    }) : null;
    const result = await tx.productImage.updateMany({
      where: { id, removedAt: null },
      data: {
        alt: description.trim(), ...(operation === "hide" ? { removedAt: new Date() } : {}),
        ...(aggregate ? { position: (aggregate._min.position ?? 0) - 1 } : {}),
      },
    });
    if (!result.count) return;
    await tx.adminAudit.create({ data: { userId: admin.id, action: `image.${operation}`, targetId: id, changes: {} } });
  });
  redirect("/admin/products?saved=1");
}
