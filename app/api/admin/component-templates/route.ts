import { asc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsComponentTemplates, universities } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { componentTemplateSaveSchema } from "@/lib/cms/validation";
import { readJsonBody } from "@/lib/cms/request";

export const runtime = "nodejs";

/** Approved reusable university components, grouped client-side by section type. */
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false });
  if (denied) return denied;
  try {
    const rows = await getDb().select({
      id: cmsComponentTemplates.id,
      name: cmsComponentTemplates.name,
      type: cmsComponentTemplates.sectionType,
      label: cmsComponentTemplates.label,
      data: cmsComponentTemplates.content,
      approvedAt: cmsComponentTemplates.approvedAt,
    }).from(cmsComponentTemplates).orderBy(asc(cmsComponentTemplates.sectionType), asc(cmsComponentTemplates.name));
    return NextResponse.json({ data: rows }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("Component templates are unavailable", 503);
  }
}

/** Mentions of the source university are university-specific facts and are rejected. */
function mentionsUniversity(value: unknown, terms: string[]): boolean {
  const text = JSON.stringify(value).toLowerCase();
  return terms.some((term) => term.length >= 3 && text.includes(term.toLowerCase()));
}

export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.universities.write" });
  if (denied) return denied;
  const body = await readJsonBody(request, 256_000);
  if (body.ok === false) return body.status === 413 ? apiError("Component template is too large", 413) : apiError("Invalid component template", 400);
  const parsed = componentTemplateSaveSchema.safeParse(body.value);
  if (!parsed.success) return apiError("Invalid component template", 400, { issues: parsed.error.issues });
  const admin = await verifyAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  const { name, section, sourceUniversityId } = parsed.data;
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      const [source] = await tx.select({ name: universities.name, slug: universities.slug })
        .from(universities).where(eq(universities.id, sourceUniversityId)).limit(1);
      if (!source) return { missingSource: true as const };
      if (mentionsUniversity({ label: section.label, data: section.data }, [source.name, source.slug])) return { universitySpecific: source.name };
      if (!(await cmsMediaReferencesExist(tx, section.data))) return { invalidMedia: true as const };
      const [row] = await tx.insert(cmsComponentTemplates).values({
        name,
        sectionType: section.type,
        label: section.label,
        content: section.data,
        createdBy: admin.id,
        approvedBy: admin.id,
      }).returning({ id: cmsComponentTemplates.id, name: cmsComponentTemplates.name, type: cmsComponentTemplates.sectionType, label: cmsComponentTemplates.label, data: cmsComponentTemplates.content, approvedAt: cmsComponentTemplates.approvedAt });
      await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: "component_template.approved", entityType: "cms_component_template", entityId: row.id, newValues: { name, type: section.type, sourceUniversityId } });
      return { row };
    });
    if ("missingSource" in result) return apiError("University not found", 404);
    if ("universitySpecific" in result) return apiError(`This component mentions ${result.universitySpecific}. Remove university-specific details before saving it as a reusable template.`, 400);
    if ("invalidMedia" in result) return apiError("Choose images from the Media Library", 400);
    return NextResponse.json({ data: result.row }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? `${error.message} ${(error as { cause?: { message?: string } }).cause?.message ?? ""}` : "";
    return /unique|duplicate/i.test(message) ? apiError("A template with this name already exists for this component", 409) : apiError("Unable to save component template", 500);
  }
}
