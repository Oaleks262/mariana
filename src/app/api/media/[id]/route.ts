import { cookies } from "next/headers";
import { adminForToken } from "../../../../server/admin-auth";
import { getDatabase } from "../../../../server/db";
import { getMediaStorage } from "../../../../server/media-storage";
import { adminCookie } from "../../../admin/session";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) return new Response(null, { status: 404 });
  const db = getDatabase();
  const storage = getMediaStorage();
  if (!db || !storage) return new Response(null, { status: 404 });

  const image = await db.productImage.findFirst({
    where: { id, removedAt: null },
    select: { product: { select: { status: true, variants: { where: { active: true }, take: 1, select: { id: true } } } } },
  });
  if (!image) return new Response(null, { status: 404 });
  const isPublic = image.product.status === "PUBLISHED" && image.product.variants.length > 0;
  if (!isPublic && !await adminForToken(db, (await cookies()).get(adminCookie)?.value)) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const size = new URL(request.url).searchParams.get("size") === "thumb" ? "thumb" : "full";
  try {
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
