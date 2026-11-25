import { desc, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogTemplates } from "@/drizzle/schema";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { blogComponentSchema } from "@/lib/cms/blogs/validation";
import { STARTER_TEMPLATES } from "@/lib/cms/blogs/starter-templates";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { inlineRichTextImages } from "@/lib/cms/blogs/rich-text";

const templateSchema = z.object({ name: z.string().trim().min(1).max(160), components: z.array(blogComponentSchema).max(120) }).strict();
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.blog.write" });
  if (denied) return denied;
  const rows = await getDb().select().from(cmsBlogTemplates).orderBy(desc(cmsBlogTemplates.updatedAt));
  // Nine built-in starter layouts (read-only, from source) followed by the saved custom templates.
  const builtIn = STARTER_TEMPLATES.map((template) => ({ id: `builtin:${template.key}`, name: template.name, type: template.type, description: template.description, components: template.components, builtIn: true }));
  return NextResponse.json({ data: [...builtIn, ...rows.map((row) => ({ ...row, type: "Custom", description: "", builtIn: false }))] }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.write" });
  if (denied) return denied;
  const parsed = templateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid blog template", 400, { issues: parsed.error.issues });
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const row = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      if (!(await cmsMediaReferencesExist(tx, [parsed.data.components, inlineRichTextImages(parsed.data.components)]))) return null;
      const [saved] = await tx.insert(cmsBlogTemplates).values({ ...parsed.data, createdBy: admin.id }).returning();
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "blog_template.created", entityType: "blog_template", entityId: saved.id, newValues: { name: saved.name } });
      return saved;
    });
    if (!row) return apiError("One or more selected images are not in the Media Library", 400);
    return NextResponse.json({ data: row }, { status: 201 });
  } catch { return apiError("A template with this name already exists", 409); }
}
