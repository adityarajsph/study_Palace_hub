import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsContent } from "@/drizzle/schema";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";
import { revalidatePublicPage } from "@/lib/cms/revalidate";
import { entrySchema } from "@/lib/cms/validation";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";
import type { ContentType } from "@/types/types";

type Context = { params: Promise<{ id: string }> };
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.pages.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("Not found", 404);
  const parsed = entrySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid content", 400, { issues: parsed.error.issues });
  const entry = parsed.data;
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      if (!(await cmsMediaReferencesExist(tx, entry.data))) return { invalidMedia: true as const, before: null, row: null };
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_content_order:countries'), 1)`);
      const [initial] = await tx.select().from(cmsContent).where(eq(cmsContent.id, id)).limit(1);
      if (!initial) return { before: null, row: null };
      // The ordering lock is acquired before reading; this serializes edits,
      // deletes, creates, and Move to Top operations against fresh state.
      const before = initial;
      if (!before) return { before: null, row: null };

      const becomesPublishedCountry = entry.type === "countries" && entry.status === "published" &&
        !(before.type === "countries" && before.status === "published");
      if (becomesPublishedCountry) {
        await tx.execute(sql`
          with ranked as (
            select id, row_number() over (order by sort_order asc, created_at asc, id asc) + 1 as position
            from cms_content
            where type = 'countries' and id <> ${id}
          )
          update cms_content as content set sort_order = ranked.position
          from ranked where content.id = ranked.id
        `);
      }

      const [row] = await tx.update(cmsContent)
        .set({ ...entry, sortOrder: becomesPublishedCountry ? 1 : before.sortOrder, updatedAt: new Date() })
        .where(eq(cmsContent.id, id)).returning();

      const countryGroupChanged = before.type === "countries" &&
        (entry.type !== "countries" || entry.status !== before.status);
      if (countryGroupChanged) {
        await tx.execute(sql`
          with ranked as (
            select id, row_number() over (order by sort_order asc, created_at asc, id asc) as position
            from cms_content where type = 'countries'
          )
          update cms_content as content set sort_order = ranked.position
          from ranked where content.id = ranked.id
        `);
      }
      return { before, row };
    });
    if ("invalidMedia" in result) return apiError("Select image files that exist in the media library", 400);
    if (!result.before || !result.row) return apiError("Not found", 404);
    const { before, row } = result;
    // the old URL may have changed (slug/type edit), so refresh both
    revalidatePublicPage(before.type as ContentType, before.slug);
    revalidatePublicPage(entry.type, entry.slug);
    return NextResponse.json({ data: row });
  } catch {
    return apiError("Unable to update content; check slug uniqueness", 409);
  }
}

export async function DELETE(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.pages.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("Not found", 404);
  try {
    const [row] = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_content_order:countries'), 1)`);
      const [before] = await tx.select().from(cmsContent).where(eq(cmsContent.id, id)).limit(1);
      if (!before) return [undefined];
      const deleted = await tx.delete(cmsContent).where(eq(cmsContent.id, id)).returning();
      if (before.type === "countries") {
        await tx.execute(sql`
          with ranked as (
            select id, row_number() over (order by sort_order asc, created_at asc, id asc) as position
            from cms_content where type = 'countries'
          )
          update cms_content as content set sort_order = ranked.position
          from ranked where content.id = ranked.id
        `);
      }
      return deleted;
    });
    if (!row) return apiError("Not found", 404);
    revalidatePublicPage(row.type as ContentType, row.slug);
    return NextResponse.json({ data: { id } });
  } catch {
    return apiError("Unable to delete content", 500);
  }
}
