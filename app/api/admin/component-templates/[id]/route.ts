import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsComponentTemplates } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

/** Removes a template only. Pages that already used it keep their own copied content. */
export async function DELETE(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.universities.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) return apiError("Template not found", 404);
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  try {
    const removed = await getDb().transaction(async (tx) => {
      const [row] = await tx.delete(cmsComponentTemplates).where(eq(cmsComponentTemplates.id, id))
        .returning({ id: cmsComponentTemplates.id, name: cmsComponentTemplates.name, type: cmsComponentTemplates.sectionType });
      if (!row) return null;
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "component_template.deleted", entityType: "cms_component_template", entityId: row.id, oldValues: { name: row.name, type: row.type } });
      return row;
    });
    return removed ? NextResponse.json({ success: true }) : apiError("Template not found", 404);
  } catch {
    return apiError("Unable to delete component template", 500);
  }
}
