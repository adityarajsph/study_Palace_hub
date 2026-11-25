import { isUuid } from "@/lib/cms/blogs/api";
import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogTemplates } from "@/drizzle/schema";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { blogComponentSchema } from "@/lib/cms/blogs/validation";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { inlineRichTextImages } from "@/lib/cms/blogs/rich-text";

const schema = z.object({ name: z.string().trim().min(1).max(160), components: z.array(blogComponentSchema).max(120) }).strict();
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.write" });
  if (denied) return denied;
  const { id } = await params;
  if (!isUuid(id)) return apiError(String(id).startsWith("builtin:") ? "Built-in templates cannot be changed; duplicate one instead" : "Template not found", String(id).startsWith("builtin:") ? 409 : 404);
  const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
  const [row] = await getDb().delete(cmsBlogTemplates).where(eq(cmsBlogTemplates.id, id)).returning({ id: cmsBlogTemplates.id, name: cmsBlogTemplates.name });
  if (row) await getDb().insert(cmsAuditLogs).values({ adminId: admin.id, action: "blog_template.deleted", entityType: "blog_template", entityId: row.id, oldValues: { name: row.name } });
  return row ? NextResponse.json({ data: { deleted: true } }) : apiError("Template not found", 404);
}
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.write" });
  if (denied) return denied;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid blog template", 400, { issues: parsed.error.issues });
  const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
  const { id } = await params;
  if (!isUuid(id)) return apiError(String(id).startsWith("builtin:") ? "Built-in templates cannot be changed; duplicate one instead" : "Template not found", String(id).startsWith("builtin:") ? 409 : 404);
  try {
    const row = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      if (!(await cmsMediaReferencesExist(tx, [parsed.data.components, inlineRichTextImages(parsed.data.components)]))) return null;
      const [saved] = await tx.update(cmsBlogTemplates).set({ ...parsed.data, updatedAt: new Date() }).where(eq(cmsBlogTemplates.id, id)).returning();
      if (saved) await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "blog_template.updated", entityType: "blog_template", entityId: saved.id, newValues: { name: saved.name } });
      return saved;
    });
    if (row === null) return apiError("One or more selected images are not in the Media Library", 400);
    return row ? NextResponse.json({ data: row }) : apiError("Template not found", 404);
  } catch { return apiError("A template with this name already exists", 409); }
}
