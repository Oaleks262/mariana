import type { PrismaClient } from "@prisma/client";
import { isArticleSlug, isContentKey } from "../domain/store-pages.ts";
import { launchDocumentSlugs, lockStoreLaunch } from "./store-launch.ts";

type Result = "saved" | "permission" | "invalid" | "conflict";

export async function storePageCommand(db: PrismaClient, actorId: string, input: {
  slug: string; operation: "draft" | "publish" | "hide"; title?: string; body?: string; version?: string; heroProductSlug?: string;
}): Promise<Result> {
  if (!isContentKey(input.slug)) return "invalid";
  const title = input.title?.trim() ?? "";
  const body = input.body?.trim().replace(/\r\n?/g, "\n") ?? "";
  const heroProductSlug = input.slug === "home" ? input.heroProductSlug?.trim() || null : null;
  if (heroProductSlug && !isArticleSlug(heroProductSlug)) return "invalid";
  if (input.operation === "draft" && (!/^[^\p{Cc}]{3,150}$/u.test(title) || !body || body.length > (input.slug === "home" ? 400 : 20_000) ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(body))) return "invalid";

  return db.$transaction<Result>(async tx => {
    const actor = await tx.adminUser.findFirst({
      where: { id: actorId, enabled: true, ...(input.operation !== "draft" ? { role: "OWNER" } : {}) },
      select: { id: true },
    });
    if (!actor) return "permission";
    if (input.operation !== "draft" && (launchDocumentSlugs as readonly string[]).includes(input.slug)) await lockStoreLaunch(tx);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.slug}, 5))`;
    const previous = await tx.storePage.findUnique({ where: { slug: input.slug } });
    if ((previous?.updatedAt.toISOString() ?? "") !== (input.version ?? "")) return "conflict";
    if (input.operation === "draft") {
      await tx.storePage.upsert({
        where: { slug: input.slug },
        create: { slug: input.slug, draftTitle: title, draftBody: body, draftHeroProductSlug: heroProductSlug },
        update: { draftTitle: title, draftBody: body, draftHeroProductSlug: heroProductSlug },
      });
    } else {
      if (!previous) return "invalid";
      const publish = input.operation === "publish";
      await tx.storePage.update({
        where: { slug: input.slug },
        data: {
          publishedTitle: publish ? previous.draftTitle : null,
          publishedBody: publish ? previous.draftBody : null,
          publishedAt: publish ? new Date() : null,
          publishedHeroProductSlug: publish ? previous.draftHeroProductSlug : null,
        },
      });
    }
    await tx.adminAudit.create({
      data: { userId: actor.id, action: `content.${input.operation}`, targetId: input.slug, changes: {} },
    });
    return "saved";
  });
}
