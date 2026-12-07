import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { MAX_UPLOAD_BYTES, prepareProductImage } from "../server/image-processing.ts";

test("generates two WebP photo sizes and removes upload metadata", async () => {
  const png = await sharp({
    create: { width: 2000, height: 1000, channels: 3, background: "#faf6f1" },
  }).withMetadata().png().toBuffer();
  const image = await prepareProductImage(png);
  const large = await sharp(image.full).metadata();
  const small = await sharp(image.thumb).metadata();
  assert.deepEqual([large.format, image.width, image.height], ["webp", 1600, 800]);
  assert.deepEqual([small.format, small.width, small.height], ["webp", 480, 240]);
  assert.equal(large.exif, undefined);
  assert.equal(small.exif, undefined);
});

test("rejects SVG, non-images and files over the upload limit", async () => {
  await assert.rejects(prepareProductImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')));
  await assert.rejects(prepareProductImage(Buffer.from("not an image")));
  await assert.rejects(prepareProductImage(Buffer.alloc(MAX_UPLOAD_BYTES + 1)));
});
