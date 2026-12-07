import { getDatabase } from "../../../server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDatabase();
  if (db) {
    try {
      // A harmless read also checks that the storefront schema exists.
      await db.product.findFirst({ select: { id: true } });
      return Response.json({ status: "ready" }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      // Network or database details must stay private.
    }
  }
  return Response.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
}
