import { NextResponse } from "next/server";
import { apiError, authorizeAdmin, requireAdmin } from "@/lib/cms/auth";
import { albumResponse } from "@/lib/cms/gallery/api";
import { listAdminAlbums, type AdminAlbumSort, type AdminAlbumStatus } from "@/lib/cms/gallery/store";
import { createAlbum } from "@/lib/cms/gallery/workflow";

export const runtime = "nodejs";

const STATUSES = new Set<AdminAlbumStatus>(["all", "draft", "published", "archived"]);
const SORTS = new Set<AdminAlbumSort>(["updated", "date", "title"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Album list for the Gallery dashboard: q, status, categoryId, from/to (album date), sort, page, pageSize. */
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.gallery.write" });
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const status = (params.get("status") ?? "all") as AdminAlbumStatus;
  const sort = (params.get("sort") ?? "updated") as AdminAlbumSort;
  if (!STATUSES.has(status)) return apiError("Unknown status filter", 400);
  if (!SORTS.has(sort)) return apiError("Unknown sort", 400);
  const categoryId = params.get("categoryId") ?? "";
  if (categoryId && !/^[0-9a-f-]{36}$/i.test(categoryId)) return apiError("Unknown category", 400);
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  if ((from && !DATE.test(from)) || (to && !DATE.test(to))) return apiError("Invalid date filter", 400);
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get("pageSize") ?? "20", 10) || 20));
  const result = await listAdminAlbums({
    q: (params.get("q") ?? "").trim().slice(0, 120), status, categoryId: categoryId || undefined,
    from: from || undefined, to: to || undefined, sort, page, pageSize,
  });
  return NextResponse.json({ data: result.items, meta: { total: result.total, page, pageSize, stats: result.stats } }, { headers: { "Cache-Control": "no-store" } });
}

/** Creates a new draft album from the saved component designs. Called once per new album; the editor then saves by id. */
export async function POST(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: true, permission: "cms.gallery.write" });
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return apiError("Invalid request body", 400);
  const admin = await requireAdmin();
  if (!admin) return apiError("Unauthorized", 401);
  return albumResponse(await createAlbum(body, admin.id));
}
