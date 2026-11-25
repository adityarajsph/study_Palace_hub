/**
 * GET /api/admin/root-slugs?slug=&type=&id=&savedSlug= — read-only availability of a root-level URL `/{slug}` for the
 * CMS URL panel (components/cms/RootUrlPanel.tsx). Advisory: every write API re-checks under a lock (claimRootSlug).
 * Any signed-in administrator; no data is changed.
 */
import { NextResponse } from "next/server";
import { apiError, authorizeAdmin } from "@/lib/cms/auth";
import { rootSlugStatus } from "@/lib/cms/root-slugs/check";
import { ROOT_SLUG_TYPES, type RootSlugType } from "@/lib/cms/root-slugs/rules";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false });
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const slug = (params.get("slug") ?? "").trim().slice(0, 200);
  const type = params.get("type") ?? "";
  const id = params.get("id");
  const savedSlug = params.get("savedSlug");
  if (!(ROOT_SLUG_TYPES as readonly string[]).includes(type)) return apiError("Unknown content type", 400);
  if (id && !UUID.test(id)) return apiError("Invalid record id", 400);
  try {
    const data = await rootSlugStatus(slug, { type: type as RootSlugType, id: id || null, savedSlug: savedSlug || null });
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("Unable to check this URL", 500);
  }
}
