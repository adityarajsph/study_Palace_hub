import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsPageUniversities, cmsPages, countries, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { revalidatePath } from "next/cache";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const statusSchema = z.object({ status: z.enum(["draft", "published", "archived"]) }).strict();
const uuid = z.uuid();

export async function PATCH(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.posts.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!uuid.safeParse(id).success) return apiError("Post not found", 404);
  const parsed = statusSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid post status", 400);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_posts_slug'), 1)`);
      const [current] = await tx.select().from(cmsPages).where(and(eq(cmsPages.id, id), eq(cmsPages.contentType, "post"))).for("update").limit(1);
      if (!current) return { missing: true as const };
      if (parsed.data.status === "published") {
        if (!current.countryId) return { invalidCountry: true as const };
        const [country] = await tx.select({ active: countries.isActive }).from(countries).where(eq(countries.id, current.countryId)).limit(1);
        if (!country?.active) return { invalidCountry: true as const };
        const linked = await tx.select({ id: universities.id, published: universities.published }).from(cmsPageUniversities)
          .innerJoin(universities, eq(universities.id, cmsPageUniversities.universityId)).where(eq(cmsPageUniversities.pageId, id));
        if (linked.some((university) => !university.published)) return { inactiveUniversities: true as const };
      }
      const publishedAt = parsed.data.status === "published" ? current.publishedAt ?? new Date() : null;
      const [updated] = await tx.update(cmsPages).set({ status: parsed.data.status, publishedAt, updatedBy: admin.id, updatedAt: new Date() }).where(eq(cmsPages.id, id)).returning();
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: `post.${parsed.data.status}`, entityType: "cms_post", entityId: id, oldValues: { status: current.status }, newValues: { status: updated.status } });
      return { post: updated, oldStatus: current.status };
    });
    if ("missing" in result) return apiError("Post not found", 404);
    if ("invalidCountry" in result) return apiError("Activate or select a country before publishing", 400);
    if ("inactiveUniversities" in result) return apiError("Publish or remove draft universities before publishing this post", 400);
    revalidatePath("/posts"); revalidatePath("/mbbs-abroad");
    revalidatePath(`/posts/${result.post.slug}`); revalidatePath(`/mbbs-abroad/${result.post.slug}`);
    return NextResponse.json({ data: result.post });
  } catch { return apiError("Unable to change post status", 500); }
}
