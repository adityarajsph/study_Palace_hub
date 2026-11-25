import { NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/cms/auth";
import { apiDocsState, buildOpenApiSpec } from "@/lib/openapi/spec";

export const runtime = "nodejs";
// The spec embeds environment-derived gating state; never cache it across requests.
export const dynamic = "force-dynamic";

/**
 * GET /api/openapi.json — OpenAPI 3.0.3 specification for every implemented endpoint.
 * Disabled (404) in production unless API_DOCS_ENABLED=true; the production opt-in still
 * requires a signed admin session. No secrets or personal data are embedded in the spec.
 */
export async function GET() {
  const state = apiDocsState();
  if (!state.enabled) return NextResponse.json({ error: { message: "Not found" } }, { status: 404 });
  if (state.requireAdminSession && !(await verifyAdmin())) {
    return NextResponse.json({ error: { message: "Not found" } }, { status: 404 });
  }
  return NextResponse.json(buildOpenApiSpec(), {
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
