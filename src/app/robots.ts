import type { MetadataRoute } from "next";
import { publicSiteOrigin } from "../server/seo";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const origin = publicSiteOrigin();
  // Private pages use their own noindex metadata, so crawlers can see the directive.
  return { rules: { userAgent: "*", allow: "/" }, ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}) };
}
