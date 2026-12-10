import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

export type ImageSize = "thumb" | "full";

const validImageId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const objectKey = (id: string, size: ImageSize) => {
  if (!validImageId.test(id) || (size !== "thumb" && size !== "full")) throw new Error("Invalid media key.");
  return `product-images/${id}/${size}.webp`;
};

export function mediaStorageConfigured() {
  const { STORAGE_BACKEND, STORAGE_DIRECTORY, STORAGE_ENDPOINT, STORAGE_BUCKET, STORAGE_ACCESS_KEY, STORAGE_SECRET_KEY } = process.env;
  return STORAGE_BACKEND === "filesystem" ? Boolean(STORAGE_DIRECTORY && isAbsolute(STORAGE_DIRECTORY)) :
    (!STORAGE_BACKEND || STORAGE_BACKEND === "s3") && Boolean(STORAGE_ENDPOINT && STORAGE_BUCKET && STORAGE_ACCESS_KEY && STORAGE_SECRET_KEY);
}

function filesystemStorage(root: string) {
  return {
    async put(id: string, size: ImageSize, body: Uint8Array) {
      const key = objectKey(id, size);
      const directory = join(root, "product-images", id);
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const temporary = join(directory, `.${randomUUID()}.tmp`);
      try {
        await writeFile(temporary, body, { flag: "wx", mode: 0o600 });
        await rename(temporary, join(root, key));
      } finally {
        await rm(temporary, { force: true });
      }
    },
    async get(id: string, size: ImageSize) {
      try {
        const bytes = Uint8Array.from(await readFile(join(root, objectKey(id, size))));
        return { Body: {
          transformToByteArray: async () => bytes,
          transformToWebStream: () => new Response(bytes).body!,
        } };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return { Body: undefined };
        throw error;
      }
    },
    async remove(id: string, size: ImageSize) {
      await rm(join(root, objectKey(id, size)), { force: true });
    },
  };
}

export function getMediaStorage() {
  if (!mediaStorageConfigured()) return undefined;
  if (process.env.STORAGE_BACKEND === "filesystem") return filesystemStorage(process.env.STORAGE_DIRECTORY!);
  const { STORAGE_ENDPOINT, STORAGE_BUCKET, STORAGE_ACCESS_KEY, STORAGE_SECRET_KEY, STORAGE_REGION } = process.env;
  if (!STORAGE_ENDPOINT || !STORAGE_BUCKET || !STORAGE_ACCESS_KEY || !STORAGE_SECRET_KEY) return undefined;
  const endpoint = new URL(STORAGE_ENDPOINT);
  if (endpoint.username || endpoint.password || (endpoint.protocol !== "https:" &&
      (process.env.NODE_ENV === "production" || endpoint.protocol !== "http:"))) {
    throw new Error("Invalid media storage endpoint.");
  }
  const client = new S3Client({
    endpoint: endpoint.href, region: STORAGE_REGION || "us-east-1", forcePathStyle: true, maxAttempts: 2,
    credentials: { accessKeyId: STORAGE_ACCESS_KEY, secretAccessKey: STORAGE_SECRET_KEY },
  });
  return {
    put(id: string, size: ImageSize, body: Uint8Array) {
      return client.send(new PutObjectCommand({
        Bucket: STORAGE_BUCKET, Key: objectKey(id, size), Body: body, ContentType: "image/webp",
      }), { abortSignal: AbortSignal.timeout(10_000) });
    },
    get(id: string, size: ImageSize) {
      return client.send(new GetObjectCommand({ Bucket: STORAGE_BUCKET, Key: objectKey(id, size) }),
        { abortSignal: AbortSignal.timeout(8_000) });
    },
    remove(id: string, size: ImageSize) {
      return client.send(new DeleteObjectCommand({ Bucket: STORAGE_BUCKET, Key: objectKey(id, size) }),
        { abortSignal: AbortSignal.timeout(8_000) });
    },
  };
}
