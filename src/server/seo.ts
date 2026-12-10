import type { Metadata } from "next";
import { stagingDemoEnabled } from "./staging-demo";

export function publicSiteOrigin() {
  if (stagingDemoEnabled()) return null;
  if (process.env.STORE_INDEXABLE !== "1" || !process.env.APP_URL) return null;
  try {
    const parsed = new URL(process.env.APP_URL);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password && parsed.pathname === "/" &&
      !parsed.search && !parsed.hash ? parsed.origin : null;
  } catch {
    return null;
  }
}

export function publicMetadata(title: string, path: string, description?: string, indexable = true): Metadata {
  const origin = indexable ? publicSiteOrigin() : null;
  return {
    title, description,
    robots: { index: Boolean(origin), follow: Boolean(origin) },
    ...(origin ? { alternates: { canonical: new URL(path, origin).href }, openGraph: { title, description, url: new URL(path, origin).href, locale: "uk_UA" } } : {}),
  };
}

export const isCleanSearch = (params: Record<string, string | string[] | undefined>) => !Object.values(params).some(Boolean);
