import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const formats = new Set(["jpeg", "png", "webp", "heif"]);

export async function prepareProductImage(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > MAX_UPLOAD_BYTES) throw new Error("Неприпустимий розмір зображення.");
  const input = sharp(bytes, { limitInputPixels: 20_000_000, failOn: "warning" });
  const info = await input.metadata();
  if (!info.format || !formats.has(info.format) || (info.pages ?? 1) !== 1 ||
      (info.format === "heif" && info.compression !== "av1")) {
    throw new Error("Підтримуються статичні JPEG, PNG, WebP і AVIF.");
  }
  const base = input.rotate().toColourspace("srgb");
  const [full, thumb] = await Promise.all([
    base.clone().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 84 })
      .toBuffer({ resolveWithObject: true }),
    base.clone().resize(480, 480, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer(),
  ]);
  return { full: full.data, thumb, width: full.info.width, height: full.info.height };
}
