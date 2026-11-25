import { NextResponse } from "next/server";
import { and, asc, desc, eq, gte, ilike, or, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsContent } from "@/drizzle/schema";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";
import { revalidatePublicPage } from "@/lib/cms/revalidate";
import { contentTypeSchema, entrySchema } from "@/lib/cms/validation";
import { cmsMediaReferencesExist } from "@/lib/cms/media-references";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false });
  if (denied) return denied;
  const type = contentTypeSchema.safeParse(new URL(request.url).searchParams.get("type"));
  if (!type.success) return apiError("Invalid content type", 400);
  const params = new URL(request.url).searchParams;
  const status = params.get("status");
  const query = (params.get("q") ?? "").trim().slice(0, 120);
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get("pageSize") ?? "50", 10) || 50));
  const sort = params.get("sort") ?? "order";
  if (!["order", "newest", "oldest", "title", "updated"].includes(sort)) return apiError("Invalid sort order", 400);
  const recentlyUpdatedDays = Number.parseInt(params.get("recent") ?? "0", 10);
  if (recentlyUpdatedDays && (!Number.isInteger(recentlyUpdatedDays) || recentlyUpdatedDays < 1 || recentlyUpdatedDays > 365)) {
    return apiError("Invalid recent update filter", 400);
  }
  if (status && !["draft", "published", "archived"].includes(status)) return apiError("Invalid status", 400);
  try {
    const db = getDb();
    const predicates = [eq(cmsContent.type, type.data)];
    if (status) predicates.push(eq(cmsContent.status, status));
    if (query) predicates.push(or(ilike(cmsContent.title, `%${query}%`), ilike(cmsContent.slug, `%${query}%`))!);
    if (recentlyUpdatedDays) predicates.push(gte(cmsContent.updatedAt, new Date(Date.now() - recentlyUpdatedDays * 24 * 60 * 60 * 1000)));
    const where = and(...predicates);
    const orderBy = sort === "newest"
      ? [desc(cmsContent.createdAt), asc(cmsContent.id)]
      : sort === "oldest"
        ? [asc(cmsContent.createdAt), asc(cmsContent.id)]
        : sort === "title"
          ? [asc(cmsContent.title), asc(cmsContent.id)]
          : sort === "updated"
            ? [desc(cmsContent.updatedAt), asc(cmsContent.id)]
            : [asc(cmsContent.sortOrder), desc(cmsContent.createdAt), asc(cmsContent.id)];
    const [rows, totals, byStatus] = await Promise.all([
      db
      .select()
      .from(cmsContent)
      .where(where)
      .orderBy(...orderBy)
      .limit(pageSize)
      .offset((page - 1) * pageSize),
      db.select({ count: sql<number>`count(*)::int` }).from(cmsContent).where(where),
      db.select({ status: cmsContent.status, count: sql<number>`count(*)::int` }).from(cmsContent).where(eq(cmsContent.type, type.data)).groupBy(cmsContent.status),
    ]);
    if (type.data === "countries" && rows.some((row) => !entrySchema.safeParse({
      type: row.type,
      slug: row.slug,
      title: row.title,
      status: row.status,
      data: row.data,
    }).success)) {
      return apiError("Stored country content is malformed and cannot be edited safely", 500);
    }
    return NextResponse.json({
      data: rows,
      pagination: { page, pageSize, total: totals[0]?.count ?? 0 },
      stats: {
        ...Object.fromEntries(byStatus.map((row) => [row.status, row.count])),
        total: byStatus.reduce((sum, row) => sum + row.count, 0),
        components: type.data === "countries"
          ? Number((await db.execute(sql<{ count: number }>`
            select coalesce(sum(
              jsonb_array_length(case
                when jsonb_typeof(data -> 'sections') = 'array' then data -> 'sections'
                else '[]'::jsonb
              end)
            ), 0)::int as count
            from cms_content where type = 'countries'
          `))[0]?.count ?? 0)
          : 0,
        lastUpdated: (await db.select({ updatedAt: cmsContent.updatedAt })
          .from(cmsContent).where(eq(cmsContent.type, type.data))
          .orderBy(desc(cmsContent.updatedAt)).limit(1))[0]?.updatedAt?.toISOString() ?? null,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("CMS database unavailable or not migrated", 503);
  }
}

export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.pages.write" });
  if (denied) return denied;
  const parsed = entrySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid content", 400, { issues: parsed.error.issues });
  const entry = parsed.data;
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`);
      if (!(await cmsMediaReferencesExist(tx, entry.data))) return { invalidMedia: true as const };
      let sortOrder = 0;
      if (entry.type === "countries") {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_content_order:countries'), 1)`);
        if (entry.status === "published") {
          await tx.execute(sql`
            with ranked as (
              select id, row_number() over (order by sort_order asc, created_at asc, id asc) + 1 as position
            from cms_content where type = 'countries'
            )
            update cms_content as content set sort_order = ranked.position
            from ranked where content.id = ranked.id
          `);
          sortOrder = 1;
        } else {
          const [latest] = await tx.select({ max: sql<number>`coalesce(max(${cmsContent.sortOrder}), 0)` })
            .from(cmsContent).where(eq(cmsContent.type, "countries"));
          sortOrder = (latest?.max ?? 0) + 1;
        }
      }
      const [row] = await tx.insert(cmsContent).values({ ...entry, sortOrder }).returning();
      return { row };
    });
    if ("invalidMedia" in result) return apiError("Select image files that exist in the media library", 400);
    revalidatePublicPage(entry.type, entry.slug);
    return NextResponse.json({ data: result.row }, { status: 201 });
  } catch (error) {
    const duplicate = error instanceof Error && /unique|duplicate/i.test(`${error.message} ${(error as { cause?: { message?: string } }).cause?.message ?? ""}`);
    return duplicate ? apiError("That slug already exists", 409) : apiError("Unable to create content", 500);
  }
}
