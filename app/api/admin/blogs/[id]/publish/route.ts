import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/drizzle";
import { cmsBlogPosts, cmsBlogVersions } from "@/drizzle/schema";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { inlineRichTextImages } from "@/lib/cms/blogs/rich-text";
import { articleSchema } from "@/lib/cms/blogs/validation";
import { isUuid, slugProblem, storedDraftSlugCheck } from "@/lib/cms/blogs/api";
import { publishRevision } from "@/lib/cms/blogs/workflow";
import { blogPath } from "@/lib/cms/blogs/seo";
import type { BlogArticle } from "@/lib/cms/blogs/public";

/** Publishes the current draft now (publishers only). The Listing Page Designer is not affected. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.publish" }); if (denied) return denied;
  const { id } = await params; const body = await request.json().catch(() => null);
  if (!isUuid(id)) return apiError("Blog not found", 404);
  if (!Number.isInteger(body?.expectedVersion)) return apiError("Expected version is required", 400);
  const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
  const pending = await storedDraftSlugCheck(id);
  const result = await getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
    const [row] = await tx.select().from(cmsBlogPosts).where(eq(cmsBlogPosts.id, id)).for("update");
    if (!row) return { error: 404 };
    if (row.draftVersion !== body.expectedVersion) return { error: 409 };
    const parsed = articleSchema.safeParse(row.draft);
    if (!parsed.success) return { error: 400, issues: parsed.error.issues };
    const article = parsed.data as unknown as BlogArticle;
    // The listing check ran for the slug read before this transaction; a draft whose slug changed since is retried.
    if (article.slug !== pending?.slug) return { error: 409 };
    const missing: Array<{ path: string[]; message: string }> = [];
    if (!article.category.trim()) missing.push({ path: ["category"], message: "Choose a category before publishing" });
    if (!article.author.trim()) missing.push({ path: ["author"], message: "Choose or enter an author before publishing" });
    const problem = await slugProblem(tx, article.slug, { id: row.id, legacyKey: row.legacyKey }, pending?.listingProblem ?? null);
    if (problem) missing.push({ path: ["slug"], message: problem });
    if (missing.length) return { error: 400, issues: missing };
    if (!(await cmsMediaReferencesExist(tx, [article, inlineRichTextImages(article)]))) return { error: 400 };
    const next = row.draftVersion + 1;
    await tx.insert(cmsBlogVersions).values({ postId: id, version: next, snapshot: article as unknown as Record<string, unknown>, createdBy: admin.id });
    await tx.update(cmsBlogPosts).set({ draftVersion: next }).where(eq(cmsBlogPosts.id, id));
    const previousSlug = (row.published as BlogArticle | null)?.slug ?? null;
    const saved = await publishRevision(tx, { ...row, draftVersion: next }, article, next, admin.id, "manual");
    return { saved, previousSlug };
  });
  if ("error" in result) return apiError(result.error === 404 ? "Blog not found" : result.error === 400 ? result.issues ? "Complete the required fields and correct the highlighted article content before publishing" : "One or more selected images are not in the Media Library" : "Article changed in another session", result.error ?? 400, result.issues ? { issues: result.issues } : undefined);
  revalidatePath("/collections/blog"); revalidatePath(blogPath(result.saved.slug));
  if (result.previousSlug && result.previousSlug !== result.saved.slug) revalidatePath(blogPath(result.previousSlug));
  return NextResponse.json({ data: result.saved });
}
