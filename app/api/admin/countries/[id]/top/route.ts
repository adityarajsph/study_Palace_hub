import { and, eq, gt, lt, ne, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { countries } from "@/drizzle/schema";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request, context: Context) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.countries.write" });
  if (denied) return denied;
  const { id } = await context.params;
  if (!UUID.test(id)) return apiError("Country not found", 404);
  try {
    const result = await getDb().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('countries_order'), 1)`);
      const [country] = await tx.select().from(countries).where(eq(countries.id, id)).limit(1);
      if (!country) return null;
      await tx.update(countries).set({ sortOrder: sql`${countries.sortOrder} + 1` })
        .where(and(
          gt(countries.sortOrder, 0),
          ne(countries.id, id),
          or(lt(countries.sortOrder, country.sortOrder), sql`${country.sortOrder} <= 0`),
        ));
      const [updated] = await tx.update(countries).set({ sortOrder: 1, updatedAt: new Date() })
        .where(eq(countries.id, id)).returning();
      return updated;
    });
    if (!result) return apiError("Country not found", 404);
    return NextResponse.json({ data: result });
  } catch {
    return apiError("Unable to move country to the top", 500);
  }
}
