import { NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogPostTags, cmsBlogPosts, cmsBlogReviewEvents, cmsBlogVersions, cmsPageRedirects } from "@/drizzle/schema";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { isUuid } from "@/lib/cms/blogs/api";
import { blogPath, legacyBlogPath } from "@/lib/cms/blogs/seo";

export const runtime = "nodejs";
const MAX_SELECTED = 50;

/**
 * Permanently deletes the selected Blog articles with their revisions, review history, tag links and the redirects that
 * pointed at them. Requires `cms.blog.publish` (the same permission that publishes and archives). Every selected article
 * is checked before anything is deleted: if one is missing or cannot be deleted, nothing is removed. Shared authors,
 * categories, tags, Media Library images and historical audit entries are never touched.
 */
export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.publish" });
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const ids: unknown = body?.ids;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_SELECTED || !ids.every((id) => typeof id === "string" && isUuid(id)) || new Set(ids).size !== ids.length) {
    return apiError(`Select between 1 and ${MAX_SELECTED} Blog articles`, 400);
  }
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const selected = ids as string[];

  const outcome = await getDb().transaction(async (tx) => {
    const rows = await tx.select().from(cmsBlogPosts).where(inArray(cmsBlogPosts.id, selected)).for("update");
    if (rows.length !== selected.length) return { kind: "missing" as const };
    // Redirects into the article, both root-level (current) and pre-migration /collections/blog/… ones.
    const paths = rows.flatMap((row) => [row.slug, String((row.published as { slug?: unknown } | null)?.slug ?? row.slug)]).flatMap((slug) => [blogPath(slug), legacyBlogPath(slug)]);
    const redirects = await tx.delete(cmsPageRedirects).where(inArray(cmsPageRedirects.newPath, [...new Set(paths)])).returning({ id: cmsPageRedirects.id });
    await tx.delete(cmsBlogVersions).where(inArray(cmsBlogVersions.postId, selected));
    await tx.delete(cmsBlogReviewEvents).where(inArray(cmsBlogReviewEvents.postId, selected));
    await tx.delete(cmsBlogPostTags).where(inArray(cmsBlogPostTags.postId, selected));
    await tx.delete(cmsBlogPosts).where(inArray(cmsBlogPosts.id, selected));
    for (const row of rows) {
      await tx.insert(cmsAuditLogs).values({
        adminId: admin.id, action: "blog.permanently_deleted", entityType: "blog", entityId: row.id,
        // legacyKey: the durable marker that keeps an imported original from returning (see readDeletionMarkers).
        oldValues: { title: row.title, slug: row.slug, status: row.status, draftVersion: row.draftVersion, publishedVersion: row.publishedVersion, legacyKey: row.legacyKey },
        newValues: { redirectsRemoved: redirects.length },
      });
    }
    return { kind: "deleted" as const, rows, redirects: redirects.length, published: rows.filter((row) => row.status === "published").length };
  });

  if (outcome.kind === "missing") return apiError("One or more selected Blog articles no longer exist. Nothing was deleted; reload the list.", 404);
  for (const row of outcome.rows) revalidatePath(blogPath(row.slug));
  revalidatePath("/collections/blog");
  revalidatePath("/collections/blog/[slug]", "page");
  revalidatePath("/collections/blog/author/[slug]", "page");
  revalidatePath("/");
  return NextResponse.json({ data: { deleted: outcome.rows.length, publishedDeleted: outcome.published, redirectsRemoved: outcome.redirects } });
}
