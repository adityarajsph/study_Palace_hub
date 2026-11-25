import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { cmsContent } from "@/drizzle/schema";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";
import { revalidatePublicPage } from "@/lib/cms/revalidate";

type Context = { params: Promise<{ id: string }> };
export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.countries.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("Not found", 404);

  try {
    const moved = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cms_content_order:countries'), 1)`);
      const [selected] = await tx.select().from(cmsContent).where(eq(cmsContent.id, id)).limit(1);
      if (!selected || selected.type !== "countries") return { error: "not-found" as const };
      await tx.execute(sql`
        with ranked as (
          select id, row_number() over (order by sort_order asc, created_at asc, id asc) + 1 as position
          from cms_content
          where type = 'countries' and id <> ${id}
        )
        update cms_content as content set sort_order = ranked.position
        from ranked where content.id = ranked.id
      `);
      const [row] = await tx.update(cmsContent).set({ sortOrder: 1, updatedAt: new Date() })
        .where(eq(cmsContent.id, id)).returning();
      return { row };
    });
    if ("error" in moved) return apiError("Not found", 404);
    revalidatePublicPage("countries", moved.row.slug);
    return NextResponse.json({ data: moved.row }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("Unable to move country to the top", 500);
  }
}
