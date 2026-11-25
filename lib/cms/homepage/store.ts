import { desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsPageVersions, cmsPages, cmsSections } from "@/drizzle/schema";
import { apiError, authorizeAdmin, verifyAdmin } from "@/lib/cms/auth";
import { readJsonBody } from "@/lib/cms/request";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import { schemaForFields, normalizeComponentData, type HomeSnapshot } from "@/lib/cms/homepage/content";
import type { HomeComponentInfo } from "@/lib/cms/homepage/registry";
import { findCmsDocument } from "@/lib/cms/homepage/page";

/**
 * Draft / publish storage shared by the Main Page CMS documents (server only):
 *   homepage  slug `__homepage`  (app/api/admin/homepage)  -> "/"
 *   footer    slug `__footer`    (app/api/admin/footer)    -> every public page
 *   navbar    slug `__navbar`    (app/api/admin/navbar)    -> every public page
 * Each document is one `cms_pages` row (content_type "page", no country or university). Drafts are
 * `cms_page_versions` snapshots `{ status, sections }`; publishing replaces its `cms_sections` in one
 * transaction. Saves are serialised by a per-document advisory lock and refused when the editor's
 * `expectedVersion` is stale. Documents are independent: saving or publishing one never touches
 * the other. Permission `cms.pages.write`; mutations are Origin-checked (CSRF) by authorizeAdmin.
 */
type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type CmsDocument = {
  slug: string;
  /** cms_pages.title when the row is created */
  title: string;
  /** "homepage" | "footer" | "site_page": audit actions (`<noun>.published`), lock key and (unless `label` is set) messages */
  noun: string;
  /** Word used in admin-facing messages (default: noun), e.g. "page". */
  label?: string;
  entityType: string;
  components: HomeComponentInfo[];
  maxSections: number;
  /**
   * Extra rules for the component list (e.g. the footer is exactly one visible footer). `action`
   * lets a document be stricter on publish than on a draft save (e.g. no placeholder text live).
   */
  refineSections?: (sections: Array<{ type: string; visible: boolean; data: Record<string, unknown> }>, addIssue: (message: string) => void, action: "draft" | "publish") => void;
  /** Called after every successful save. */
  revalidate: () => void;
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const isSnapshot = (value: unknown): value is HomeSnapshot => Boolean(value) && typeof value === "object" && Array.isArray((value as HomeSnapshot).sections);

async function latestVersion(db: Pick<Tx, "select">, pageId: string) {
  const [row] = await db.select({ versionNumber: cmsPageVersions.versionNumber, snapshot: cmsPageVersions.snapshot, createdAt: cmsPageVersions.createdAt })
    .from(cmsPageVersions).where(eq(cmsPageVersions.pageId, pageId)).orderBy(desc(cmsPageVersions.versionNumber)).limit(1);
  return row ?? null;
}

export function createCmsDocumentHandlers(doc: CmsDocument) {
  const label = doc.label ?? doc.noun;
  const findComponent = (type: string) => doc.components.find((component) => component.type === type);
  const sectionSchema = z.object({ id: z.uuid(), type: z.string().max(80), visible: z.boolean(), data: z.record(z.string(), z.unknown()) }).strict()
    .superRefine((section, context) => {
      const component = findComponent(section.type);
      if (!component) { context.addIssue({ code: "custom", path: ["type"], message: `Unknown ${label} component` }); return; }
      // Normalize data: remove unknown keys for backward compatibility (e.g., legacy "blogs" property)
      const normalizedData = normalizeComponentData(component.fields, section.data);
      const parsed = schemaForFields(component.fields).safeParse(normalizedData);
      if (!parsed.success) for (const issue of parsed.error.issues) context.addIssue({ code: "custom", path: ["data", ...issue.path.map((part) => typeof part === "symbol" ? String(part) : part)], message: issue.message });
    });
  const saveSchema = z.object({
    action: z.enum(["draft", "publish", "unpublish"]),
    expectedVersion: z.number().int().min(0).max(1_000_000),
    sections: z.array(sectionSchema).max(doc.maxSections).optional(),
  }).strict().superRefine((value, context) => {
    if (value.action === "unpublish") return;
    if (!value.sections) { context.addIssue({ code: "custom", path: ["sections"], message: "Components are required" }); return; }
    if (new Set(value.sections.map((section) => section.id)).size !== value.sections.length) context.addIssue({ code: "custom", path: ["sections"], message: "Component IDs must be unique" });
    for (const component of doc.components) {
      if (!component.duplicable && value.sections.filter((section) => section.type === component.type).length > 1) context.addIssue({ code: "custom", path: ["sections"], message: `${component.name} can appear only once` });
    }
    doc.refineSections?.(value.sections, (message) => context.addIssue({ code: "custom", path: ["sections"], message }), value.action);
  });

  function describeIssues(issues: Array<{ path: PropertyKey[]; message: string }>, sections: unknown) {
    const list = Array.isArray(sections) ? sections as Array<{ type?: unknown }> : [];
    return [...new Set(issues.map((issue) => {
      const [root, index, ...rest] = issue.path.map(String);
      if (root !== "sections" || index === undefined) return issue.message;
      const type = list[Number(index)]?.type;
      const name = typeof type === "string" ? findComponent(type)?.name ?? type : `Component ${Number(index) + 1}`;
      const field = rest.filter((part) => part !== "data").map((part) => /^\d+$/.test(part) ? `item ${Number(part) + 1}` : part).join(" › ");
      return `${name} (position ${Number(index) + 1})${field ? ` › ${field}` : ""}: ${issue.message}`;
    }))].slice(0, 20);
  }

  async function GET(request: Request) {
    const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.pages.write" });
    if (denied) return denied;
    try {
      const db = getDb();
      const page = await findCmsDocument(db, doc.slug);
      const params = new URL(request.url).searchParams;
      if (params.has("versions")) {
        const rows = page ? await db.select({ versionNumber: cmsPageVersions.versionNumber, snapshot: cmsPageVersions.snapshot, createdAt: cmsPageVersions.createdAt })
          .from(cmsPageVersions).where(eq(cmsPageVersions.pageId, page.id)).orderBy(desc(cmsPageVersions.versionNumber)).limit(50) : [];
        return NextResponse.json({ data: rows.map((row) => ({ version: row.versionNumber, status: isSnapshot(row.snapshot) ? row.snapshot.status : "draft", createdAt: row.createdAt, components: isSnapshot(row.snapshot) ? row.snapshot.sections.length : 0 })) }, { headers: { "Cache-Control": "no-store" } });
      }
      if (params.has("version")) {
        const number = Number(params.get("version"));
        if (!page || !Number.isInteger(number) || number < 1) return apiError("Version not found", 404);
        const [row] = await db.select({ snapshot: cmsPageVersions.snapshot }).from(cmsPageVersions).where(sql`${cmsPageVersions.pageId} = ${page.id} and ${cmsPageVersions.versionNumber} = ${number}`).limit(1);
        if (!row || !isSnapshot(row.snapshot)) return apiError("Version not found", 404);
        return NextResponse.json({ data: { version: number, sections: row.snapshot.sections } }, { headers: { "Cache-Control": "no-store" } });
      }
      const latest = page ? await latestVersion(db, page.id) : null;
      const snapshot = latest && isSnapshot(latest.snapshot) ? latest.snapshot : null;
      return NextResponse.json({ data: {
        page: page ? { status: page.status, publishedAt: page.publishedAt, updatedAt: page.updatedAt } : null,
        version: latest?.versionNumber ?? 0,
        saved: snapshot ? { status: snapshot.status, sections: snapshot.sections } : null,
        hasUnpublishedChanges: page?.status === "published" && snapshot?.status === "draft",
      } }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return apiError(`${capitalize(label)} CMS is unavailable`, 503);
    }
  }

  async function PUT(request: Request) {
    const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.pages.write" });
    if (denied) return denied;
    const body = await readJsonBody(request, 2_000_000);
    if (body.ok === false) return body.status === 413 ? apiError(`${capitalize(label)} content is too large`, 413) : apiError(`Invalid ${label} content`, 400);
    const parsed = saveSchema.safeParse(body.value);
    if (!parsed.success) {
      const fieldErrors = describeIssues(parsed.error.issues, (body.value as { sections?: unknown } | null)?.sections);
      return apiError(`Please fix ${fieldErrors.length === 1 ? "this field" : `these ${fieldErrors.length} fields`} before saving.`, 400, { fieldErrors });
    }
    const admin = await verifyAdmin();
    if (!admin) return apiError("Unauthorized", 401);
    const input = parsed.data;
    try {
      const result = await getDb().transaction(async (tx) => {
        // One save per document at a time; stale editors are refused instead of overwriting newer work.
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`cms_${doc.noun}`}), 1)`);
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
        const current = await findCmsDocument(tx, doc.slug);
        const latest = current ? await latestVersion(tx, current.id) : null;
        const versionNumber = latest?.versionNumber ?? 0;
        if (input.expectedVersion !== versionNumber) return { error: "conflict" as const };
        const now = new Date();
        if (input.action === "unpublish") {
          if (!current || current.status !== "published" || !latest || !isSnapshot(latest.snapshot)) return { error: "state" as const };
          await tx.update(cmsPages).set({ status: "draft", publishedAt: null, updatedBy: admin.id, updatedAt: now }).where(eq(cmsPages.id, current.id));
          await tx.insert(cmsPageVersions).values({ pageId: current.id, versionNumber: versionNumber + 1, snapshot: { status: "draft", sections: latest.snapshot.sections } satisfies HomeSnapshot, createdBy: admin.id });
          await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: `${doc.noun}.unpublished`, entityType: doc.entityType, entityId: current.id, oldValues: { status: "published" }, newValues: { status: "draft" } });
          return { status: "draft", version: versionNumber + 1 };
        }
        const sections = input.sections!;
        if (!(await cmsMediaReferencesExist(tx, sections))) return { error: "media" as const };
        if (input.action === "publish" && !sections.some((section) => section.visible)) return { error: "empty" as const };
        const page = current ?? (await tx.insert(cmsPages).values({
          title: doc.title, slug: doc.slug, status: "draft", contentType: "page", createdBy: admin.id, updatedBy: admin.id, createdAt: now, updatedAt: now,
        }).returning())[0];
        if (input.action === "draft") {
          await tx.update(cmsPages).set({ updatedBy: admin.id, updatedAt: now }).where(eq(cmsPages.id, page.id));
          await tx.insert(cmsPageVersions).values({ pageId: page.id, versionNumber: versionNumber + 1, snapshot: { status: "draft", sections } satisfies HomeSnapshot, createdBy: admin.id });
          await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: `${doc.noun}.draft_saved`, entityType: doc.entityType, entityId: page.id, newValues: { version: versionNumber + 1, components: sections.length } });
          return { status: page.status, version: versionNumber + 1 };
        }
        // Publish: replace the live component list in the same transaction (all or nothing).
        await tx.delete(cmsSections).where(eq(cmsSections.pageId, page.id));
        await tx.insert(cmsSections).values(sections.map((section, index) => ({
          pageId: page.id, sectionType: section.type, sectionName: findComponent(section.type)?.name ?? section.type,
          content: section.data, sortOrder: index + 1, isVisible: section.visible, updatedAt: now,
        })));
        await tx.update(cmsPages).set({ status: "published", publishedAt: page.publishedAt ?? now, updatedBy: admin.id, updatedAt: now }).where(eq(cmsPages.id, page.id));
        await tx.insert(cmsPageVersions).values({ pageId: page.id, versionNumber: versionNumber + 1, snapshot: { status: "published", sections } satisfies HomeSnapshot, createdBy: admin.id });
        await tx.insert(cmsAuditLogs).values({ adminId: admin.id, action: `${doc.noun}.published`, entityType: doc.entityType, entityId: page.id, newValues: { version: versionNumber + 1, components: sections.length } });
        return { status: "published", version: versionNumber + 1 };
      });
      if ("error" in result) {
        switch (result.error) {
          case "conflict": return apiError(`The ${label} changed after you opened it. Reload before saving to avoid replacing newer work.`, 409);
          case "media": return apiError("Choose images from the Media Library", 400);
          case "empty": return apiError(`Show at least one component before publishing the ${label}`, 400);
          case "state": return apiError(`The ${label} is not published`, 409);
        }
      }
      doc.revalidate();
      return NextResponse.json({ data: result });
    } catch (error) {
      console.error(`${capitalize(doc.noun)} save failed`, error instanceof Error ? error.message : "Unknown error");
      return apiError(`Unable to save the ${label}`, 500);
    }
  }

  return { GET, PUT };
}
