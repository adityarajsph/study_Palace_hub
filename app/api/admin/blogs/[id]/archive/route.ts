import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogPosts } from "@/drizzle/schema";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { isUuid } from "@/lib/cms/blogs/api";
import { recordEvent } from "@/lib/cms/blogs/workflow";
import { blogPath } from "@/lib/cms/blogs/seo";

/** Archives an article: removed from the public site, kept with all revisions; restore makes it a draft again. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.publish" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError("Blog not found", 404);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const row = await getDb().transaction(async (tx) => {
    const [current] = await tx.select().from(cmsBlogPosts).where(eq(cmsBlogPosts.id, id)).for("update");
    if (!current) return null;
    const [saved] = await tx.update(cmsBlogPosts).set({ status: "archived", published: null, publishedVersion: null, publishedAt: null, featured: false, scheduledFor: null, scheduledVersion: null, scheduledBy: null, scheduleError: null, updatedBy: admin.id, updatedAt: sql`now()` }).where(eq(cmsBlogPosts.id, id)).returning();
    await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "blog.archived", entityType: "blog", entityId: id, newValues: { slug: saved.slug } });
    await recordEvent(tx, id, admin.id, "archived", current.status, "archived", current.draftVersion);
    return saved;
  });
  if (!row) return apiError("Blog not found", 404);
  revalidatePath("/collections/blog"); revalidatePath(blogPath(row.slug));
  return NextResponse.json({ data: row });
}
