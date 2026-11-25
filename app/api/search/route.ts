import { searchPublicContent } from "@/lib/search/store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q") ?? "";
  const headers = { "Cache-Control": "no-store" };
  if (query.length > 160) return Response.json({ error: "Use at most 160 characters." }, { status: 400, headers });
  try {
    return Response.json({ results: await searchPublicContent(query) }, { headers });
  } catch {
    return Response.json({ error: "Search is temporarily unavailable. Please try again." }, { status: 503, headers });
  }
}
