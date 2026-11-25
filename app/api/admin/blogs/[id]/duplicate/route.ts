import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogPosts, cmsBlogVersions } from "@/drizzle/schema";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { isUuid, rootSlugProblem } from "@/lib/cms/blogs/api";
import { recordEvent, syncArticleRelations } from "@/lib/cms/blogs/workflow";
import type { BlogArticle } from "@/lib/cms/blogs/public";

/** Independent copy of the current draft: fresh block IDs, unique slug, never featured, scheduled or imported. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.write" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Blog not found", 404);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const [source] = await getDb().select().from(cmsBlogPosts).where(eq(cmsBlogPosts.id, id)).limit(1);
  if (!source) return apiError("Blog not found", 404);
  const article = structuredClone(source.draft) as unknown as BlogArticle;
  const suffix = randomUUID().slice(0, 8);
  article.title = `${source.title} (copy)`.slice(0, 255);
  article.slug = `${String(article.slug ?? source.slug).slice(0, 100)}-copy-${suffix}`;
  article.featured = false; article.featuredOrder = 0; article.legacySource = "";
  if (Array.isArray(article.components)) article.components = article.components.map((component) => ({ ...component, id: randomUUID() }));
  try {
    const result = await getDb().transaction(async (tx) => {
      // The copy's root-level URL must be free site-wide (the random suffix makes a clash unlikely, not impossible).
      if (await rootSlugProblem(tx, article.slug, null)) throw new Error("slug");
      const [row] = await tx.insert(cmsBlogPosts).values({ title: article.title, slug: article.slug, subtitle: source.subtitle, category: source.category, author: source.author, featuredImage: source.featuredImage, seo: source.seo, draft: article as unknown as Record<string, unknown>, createdBy: admin.id, updatedBy: admin.id, writerId: admin.id }).returning();
      const relations = await syncArticleRelations(tx, row.id, article);
      if (!relations.ok) throw new Error("relations");
      await tx.insert(cmsBlogVersions).values({ postId: row.id, version: 1, snapshot: article as unknown as Record<string, unknown>, createdBy: admin.id });
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "blog.duplicated", entityType: "blog", entityId: row.id, newValues: { sourceId: id, slug: row.slug } });
      await recordEvent(tx, row.id, admin.id, "duplicated", null, "draft", 1, `Copy of ${source.slug}`);
      return row;
    });
    return NextResponse.json({ data: result }, { status: 201 });
  } catch { return apiError("Could not duplicate the blog article", 409); }
}
