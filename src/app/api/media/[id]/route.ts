import { cookies } from "next/headers";
import { readFile } from "node:fs/promises";
import { adminForToken } from "../../../../server/admin-auth";
import { getDatabase } from "../../../../server/db";
import { getMediaStorage } from "../../../../server/media-storage";
import { stagingDemoEnabled } from "../../../../server/staging-demo";
import { isStagingDemoImage } from "../../../../domain/product-media";
import { adminCookie } from "../../../admin/session";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) return new Response(null, { status: 404 });
  const size = new URL(request.url).searchParams.get("size") === "thumb" ? "thumb" : "full";
  if (isStagingDemoImage(id)) {
    if (!stagingDemoEnabled()) return new Response(null, { status: 404 });
    try {
      const body = await readFile(`/run/vovkun-demo/${size}.webp`);
      return new Response(new Uint8Array(body), {
        headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=300" },
      });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  const db = getDatabase();
  if (!db) return new Response(null, { status: 404 });

  const image = await db.productImage.findFirst({
    where: { id, removedAt: null },
    select: { product: { select: { status: true, variants: { where: { active: true }, take: 1, select: { id: true } } } } },
  });
  if (!image) return new Response(null, { status: 404 });
  const isPublic = image.product.status === "PUBLISHED" && image.product.variants.length > 0;
  if (!isPublic && !await adminForToken(db, (await cookies()).get(adminCookie)?.value)) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const storage = getMediaStorage();
    if (!storage) return new Response(null, { status: 404 });
    const object = await storage.get(id, size);
    if (!object.Body) return new Response(null, { status: 404 });
    return new Response(object.Body.transformToWebStream(), {
      headers: {
        "Content-Type": "image/webp",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": isPublic ? "public, max-age=60" : "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "NoSuchKey") return new Response(null, { status: 404 });
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
