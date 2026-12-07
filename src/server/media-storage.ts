import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export type ImageSize = "thumb" | "full";

export function getMediaStorage() {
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
  const key = (id: string, size: ImageSize) => `product-images/${id}/${size}.webp`;
  return {
    put(id: string, size: ImageSize, body: Uint8Array) {
      return client.send(new PutObjectCommand({
        Bucket: STORAGE_BUCKET, Key: key(id, size), Body: body, ContentType: "image/webp",
      }), { abortSignal: AbortSignal.timeout(10_000) });
    },
    get(id: string, size: ImageSize) {
      return client.send(new GetObjectCommand({ Bucket: STORAGE_BUCKET, Key: key(id, size) }),
        { abortSignal: AbortSignal.timeout(8_000) });
    },
    remove(id: string, size: ImageSize) {
      return client.send(new DeleteObjectCommand({ Bucket: STORAGE_BUCKET, Key: key(id, size) }),
        { abortSignal: AbortSignal.timeout(8_000) });
    },
  };
}
