/**
 * Admin API handlers for Blog authors, categories and tags (one factory, three thin route files).
 * List/search, create, edit, archive and safe delete (refused while articles reference the record; archive
 * instead). Slugs are unique; every change is audited. Requires cms.blog.write (read) / cms.blog.publish (write).
 */
import { NextResponse } from "next/server";
import { asc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogAuthors, cmsBlogCategories, cmsBlogPostTags, cmsBlogPosts, cmsBlogTags, countries } from "@/drizzle/schema";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { isSafeCountryImage } from "@/lib/cms/validation";
import { isCmsMediaUrl } from "@/lib/cms/media";
import { isUuid } from "@/lib/cms/blogs/api";

const slug = z.string().trim().min(1).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens");
const status = z.enum(["active", "archived"]).default("active");
const photo = z.string().trim().max(1000).default("").refine((value) => !value || (isSafeCountryImage(value) && (!value.includes("/cms/") || isCmsMediaUrl(value))), "Choose a photo from the Media Library");
const socialUrl = z.string().trim().max(300).refine((value) => !value || /^https:\/\/[^\s]+$/i.test(value), "Use an HTTPS profile URL");

const SCHEMAS = {
  author: z.object({
    name: z.string().trim().min(1).max(200), slug, designation: z.string().trim().max(200).default(""), bio: z.string().trim().max(4000).default(""),
    qualifications: z.string().trim().max(1000).default(""), photo, status,
    social: z.object({ linkedin: socialUrl.default(""), twitter: socialUrl.default(""), website: socialUrl.default("") }).strict().default({ linkedin: "", twitter: "", website: "" }),
  }).strict(),
  category: z.object({
    name: z.string().trim().min(1).max(160), slug, description: z.string().trim().max(2000).default(""),
    kind: z.enum(["topic", "country"]).default("topic"), countryId: z.union([z.uuid(), z.null()]).default(null), status, sortOrder: z.number().int().min(0).max(9999).default(0),
  }).strict().refine((value) => value.kind === "topic" || value.countryId, { message: "Choose the country for a country category", path: ["countryId"] }),
  tag: z.object({ name: z.string().trim().min(1).max(120), slug, status }).strict(),
} as const;
type Kind = keyof typeof SCHEMAS;
const TABLES = { author: cmsBlogAuthors, category: cmsBlogCategories, tag: cmsBlogTags } as const;

async function usage(kind: Kind, id: string): Promise<number> {
  const db = getDb();
  if (kind === "tag") return (await db.select({ n: sql<number>`count(*)::int` }).from(cmsBlogPostTags).where(eq(cmsBlogPostTags.tagId, id)))[0].n;
  const column = kind === "author" ? cmsBlogPosts.authorId : cmsBlogPosts.categoryId;
  // Draft relations live in columns; published revisions also reference the id inside their JSON.
  const key = kind === "author" ? "authorId" : "categoryId";
  return (await db.select({ n: sql<number>`count(*)::int` }).from(cmsBlogPosts).where(or(eq(column, id), sql`${cmsBlogPosts.published}->>${key} = ${id}`)))[0].n;
}

export function taxonomyCollection(kind: Kind) {
  const table = TABLES[kind];
  return {
    async GET(request: Request) {
      const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.blog.write" }); if (denied) return denied;
      const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 120);
      const rows = await getDb().select().from(table).where(q ? or(ilike(table.name, `%${q}%`), ilike(table.slug, `%${q}%`)) : undefined).orderBy(asc(table.name)).limit(500);
      const withUsage = await Promise.all(rows.map(async (row) => ({ ...row, usage: await usage(kind, row.id) })));
      const countryNames = kind === "category" ? new Map((await getDb().select({ id: countries.id, name: countries.name }).from(countries)).map((country) => [country.id, country.name])) : null;
      return NextResponse.json({ data: withUsage.map((row) => countryNames && "countryId" in row ? { ...row, countryName: row.countryId ? countryNames.get(row.countryId) ?? "" : "" } : row) }, { headers: { "Cache-Control": "no-store" } });
    },
    async POST(request: Request) {
      const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.publish" }); if (denied) return denied;
      const parsed = SCHEMAS[kind].safeParse(await request.json().catch(() => null));
      if (!parsed.success) return apiError(`Please correct the ${kind} fields`, 400, { issues: parsed.error.issues });
      const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
      try {
        const values = { ...parsed.data, ...(kind === "author" ? { createdBy: admin.id } : {}) };
        const [row] = await getDb().insert(table).values(values as never).returning();
        await getDb().insert(cmsAuditLogs).values({ adminId: admin.id, action: `blog_${kind}.created`, entityType: `blog_${kind}`, entityId: row.id, newValues: { slug: row.slug, name: row.name } });
        return NextResponse.json({ data: row }, { status: 201 });
      } catch { return apiError(`A ${kind} with this slug already exists`, 409); }
    },
  };
}

export function taxonomyItem(kind: Kind) {
  const table = TABLES[kind];
  type Context = { params: Promise<{ id: string }> };
  return {
    async PATCH(request: Request, { params }: Context) {
      const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.publish" }); if (denied) return denied;
      const { id } = await params; if (!isUuid(id)) return apiError("Not found", 404);
      const parsed = SCHEMAS[kind].safeParse(await request.json().catch(() => null));
      if (!parsed.success) return apiError(`Please correct the ${kind} fields`, 400, { issues: parsed.error.issues });
      const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
      try {
        const [row] = await getDb().update(table).set({ ...parsed.data, updatedAt: sql`now()` } as never).where(eq(table.id, id)).returning();
        if (!row) return apiError("Not found", 404);
        await getDb().insert(cmsAuditLogs).values({ adminId: admin.id, action: `blog_${kind}.updated`, entityType: `blog_${kind}`, entityId: id, newValues: { slug: row.slug, status: row.status } });
        return NextResponse.json({ data: row });
      } catch { return apiError(`A ${kind} with this slug already exists`, 409); }
    },
    async DELETE(request: Request, { params }: Context) {
      const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.publish" }); if (denied) return denied;
      const { id } = await params; if (!isUuid(id)) return apiError("Not found", 404);
      const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
      const used = await usage(kind, id);
      if (used) return apiError(`This ${kind} is used by ${used} article(s). Archive it instead, or reassign those articles first.`, 409);
      const [row] = await getDb().delete(table).where(eq(table.id, id)).returning();
      if (!row) return apiError("Not found", 404);
      await getDb().insert(cmsAuditLogs).values({ adminId: admin.id, action: `blog_${kind}.deleted`, entityType: `blog_${kind}`, entityId: id, oldValues: { slug: row.slug, name: row.name } });
      return NextResponse.json({ data: { deleted: true } });
    },
  };
}
