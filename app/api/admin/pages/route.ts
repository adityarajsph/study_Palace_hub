import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsPageOverrides } from "@/drizzle/schema";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";
import { revalidatePublicPage } from "@/lib/cms/revalidate";
import { contentTypeSchema, pageOverridesBodySchema, slugSchema } from "@/lib/cms/validation";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";

/**
 * Saved edits for the existing code-defined pages (live-route editor).
 *   GET    ?type=&slug=   -> { data: { overrides } }
 *   PUT    { type, slug, overrides }  -> upsert (replaces the page's edits)
 *   DELETE ?type=&slug=   -> reset the page to its built-in content
 * An empty `overrides` object deletes the row.
 */
export const runtime = "nodejs";

function readTarget(request: Request) {
  const params = new URL(request.url).searchParams;
  const type = contentTypeSchema.safeParse(params.get("type"));
  const slug = slugSchema.safeParse(params.get("slug"));
  return type.success && slug.success ? { type: type.data, slug: slug.data } : null;
}

export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false });
  if (denied) return denied;
  const target = readTarget(request);
  if (!target) return apiError("Invalid type or slug", 400);
  try {
    const [row] = await getDb()
      .select({ data: cmsPageOverrides.data })
      .from(cmsPageOverrides)
      .where(and(eq(cmsPageOverrides.type, target.type), eq(cmsPageOverrides.slug, target.slug)))
      .limit(1);
    return NextResponse.json({ data: { overrides: row?.data ?? {} } }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("CMS database unavailable or not migrated", 503);
  }
}

export async function PUT(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.pages.write" });
  if (denied) return denied;
  const parsed = pageOverridesBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid content", 400, { issues: parsed.error.issues });
  const { type, slug, overrides } = parsed.data;
  const db = getDb();
  try {
    const valid = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      if (!(await cmsMediaReferencesExist(tx, overrides))) return false;
      if (Object.keys(overrides).length === 0) {
        await tx.delete(cmsPageOverrides).where(and(eq(cmsPageOverrides.type, type), eq(cmsPageOverrides.slug, slug)));
      } else {
        await tx.insert(cmsPageOverrides).values({ type, slug, data: overrides }).onConflictDoUpdate({
          target: [cmsPageOverrides.type, cmsPageOverrides.slug], set: { data: overrides, updatedAt: sql`now()` },
        });
      }
      return true;
    });
    if (!valid) return apiError("Select image files that exist in the media library", 400);
    revalidatePublicPage(type, slug);
    return NextResponse.json({ data: { ok: true } });
  } catch {
    return apiError("Unable to save page edits", 500);
  }
}

export async function DELETE(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.pages.write" });
  if (denied) return denied;
  const target = readTarget(request);
  if (!target) return apiError("Invalid type or slug", 400);
  try {
    await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      await tx.delete(cmsPageOverrides).where(and(eq(cmsPageOverrides.type, target.type), eq(cmsPageOverrides.slug, target.slug)));
    });
    revalidatePublicPage(target.type, target.slug);
    return NextResponse.json({ data: { ok: true } });
  } catch {
    return apiError("Unable to reset page", 500);
  }
}
