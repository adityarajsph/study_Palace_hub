import { NextResponse } from "next/server";
import { desc, eq, like } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogPosts, cmsPageRedirects } from "@/drizzle/schema";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { isUuid } from "@/lib/cms/blogs/api";

export const runtime = "nodejs";
const PREFIX = "/collections/blog/";
const blogPathOf = (value: string) => value.startsWith(PREFIX) ? value.slice(PREFIX.length) : null;
// Local paths only (the cms_page_redirects CHECK constraint enforces the same): no open redirects.
const localPath = z.string().trim().max(500).regex(/^\/(?!\/)[A-Za-z0-9._~\-/]*$/, "Use a site path such as /collections/blog/new-slug");

/** Blog redirects (permanent 301): automatic ones from slug changes plus manually added ones. */
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.blog.write" }); if (denied) return denied;
  const rows = await getDb().select().from(cmsPageRedirects).where(like(cmsPageRedirects.oldPath, `${PREFIX}%`)).orderBy(desc(cmsPageRedirects.createdAt)).limit(500);
  return NextResponse.json({ data: rows.map((row) => ({ ...row, type: 301, status: "active" })) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.publish" }); if (denied) return denied;
  const parsed = z.object({ oldPath: localPath, newPath: localPath }).strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return apiError("Please correct the redirect paths", 400, { issues: parsed.error.issues });
  const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
  const oldPath = parsed.data.oldPath.replace(/\/+$/, ""); const newPath = parsed.data.newPath.replace(/\/+$/, "") || "/";
  const oldSlug = blogPathOf(oldPath);
  if (!oldSlug || oldSlug.includes("/")) return apiError("The source must be a Blog article path (/collections/blog/<slug>)", 400, { issues: [{ path: ["oldPath"], message: "Blog article path required" }] });
  if (oldPath === newPath) return apiError("A redirect cannot point to itself", 400, { issues: [{ path: ["newPath"], message: "Loop" }] });
  const db = getDb();
  const [active] = await db.select({ id: cmsBlogPosts.id }).from(cmsBlogPosts).where(eq(cmsBlogPosts.slug, oldSlug)).limit(1);
  if (active) return apiError("An article still uses this path; change its slug instead", 409, { issues: [{ path: ["oldPath"], message: "Conflicts with an existing article" }] });
  const [loop] = await db.select({ id: cmsPageRedirects.id }).from(cmsPageRedirects).where(eq(cmsPageRedirects.oldPath, newPath)).limit(1);
  if (loop) return apiError("The destination is itself redirected (chain or loop). Point to the final URL.", 409, { issues: [{ path: ["newPath"], message: "Redirect chain" }] });
  try {
    const [row] = await db.insert(cmsPageRedirects).values({ oldPath, newPath, createdBy: admin.id }).returning();
    await db.insert(cmsAuditLogs).values({ adminId: admin.id, action: "blog_redirect.created", entityType: "blog_redirect", entityId: row.id, newValues: { oldPath, newPath } });
    return NextResponse.json({ data: row }, { status: 201 });
  } catch { return apiError("A redirect for this source path already exists", 409); }
}

export async function DELETE(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.blog.publish" }); if (denied) return denied;
  const id = new URL(request.url).searchParams.get("id");
  if (!isUuid(id)) return apiError("Not found", 404);
  const admin = await requireAdmin(); if (!admin) return apiError("Unauthorized", 401);
  const [row] = await getDb().select().from(cmsPageRedirects).where(eq(cmsPageRedirects.id, id)).limit(1);
  // Only Blog redirects are managed here; other modules' redirects are never touched.
  if (!row || !row.oldPath.startsWith(PREFIX)) return apiError("Not found", 404);
  await getDb().delete(cmsPageRedirects).where(eq(cmsPageRedirects.id, id));
  await getDb().insert(cmsAuditLogs).values({ adminId: admin.id, action: "blog_redirect.deleted", entityType: "blog_redirect", entityId: id, oldValues: { oldPath: row.oldPath, newPath: row.newPath } });
  return NextResponse.json({ data: { deleted: true } });
}
