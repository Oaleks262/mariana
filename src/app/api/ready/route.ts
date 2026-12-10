import { getDatabase } from "../../../server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDatabase();
  if (db) {
    try {
      // A harmless read also checks the latest catalog migration.
      await db.productVariant.findFirst({ select: { packedWeightGrams: true } });
      if (process.env.STORE_CHECKOUT_MODE === "owner") {
        await db.storeLaunch.findFirst({ select: { id: true } });
        await db.storePolicyRevision.findFirst({ select: { version: true } });
      }
      return Response.json({ status: "ready" }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      // Network or database details must stay private.
    }
  }
  return Response.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
}
