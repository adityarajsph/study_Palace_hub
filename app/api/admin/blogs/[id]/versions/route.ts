import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/drizzle";
import { cmsBlogVersions } from "@/drizzle/schema";
import { authorizeAdmin } from "@/lib/cms/auth";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.blog.write" });
  if (denied) return denied;
  const { id } = await params;
  const rows = await getDb().select().from(cmsBlogVersions).where(eq(cmsBlogVersions.postId, id)).orderBy(desc(cmsBlogVersions.version));
  return NextResponse.json({ data: rows }, { headers: { "Cache-Control": "no-store" } });
}
