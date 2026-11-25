import { NextResponse } from "next/server";
import { authorizeAdmin } from "@/lib/cms/auth";
import { searchEventOptions } from "@/lib/cms/gallery/store";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Events an album may be linked to. q = title search (up to 50 results); id = the currently linked Event, returned even
 * when it is outside the search. Read-only; only title, status and date are returned (no registration or attendee data).
 */
export async function GET(request: Request) {
  const denied = await authorizeAdmin(request, { mutating: false, permission: "cms.gallery.write" });
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const id = params.get("id") ?? "";
  const selectedId = UUID.test(id) ? id : null;
  const limit = Math.min(50, Math.max(1, Number.parseInt(params.get("limit") ?? "50", 10) || 50));
  return NextResponse.json({ data: await searchEventOptions({ q, selectedId, limit }) }, { headers: { "Cache-Control": "no-store" } });
}
