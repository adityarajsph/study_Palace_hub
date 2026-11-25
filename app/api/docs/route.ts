import { NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/cms/auth";
import { apiDocsState, type ApiDocsState } from "@/lib/openapi/spec";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODE_LABELS: Record<ApiDocsState["mode"], string> = {
  sandbox: "SANDBOX — verified isolated test environment. Mutations are allowed and safe (synthetic test data only).",
  readonly: "READ-ONLY — Try it out executes GET requests only. Mutations are enabled exclusively on the isolated test server (npm run test:server, database studypalace_test).",
  "production-readonly": "PRODUCTION (read-only) — interactive execution is disabled entirely. Sign-in required to view the documentation.",
  disabled: "DISABLED",
};

function htmlEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** GET /api/docs — Swagger UI (self-hosted swagger-ui-dist, same-origin assets, CSP-compliant). */
export async function GET() {
  const state = apiDocsState();
  if (!state.enabled) return NextResponse.json({ error: { message: "Not found" } }, { status: 404 });
  if (state.requireAdminSession && !(await verifyAdmin())) {
    return NextResponse.json({ error: { message: "Not found" } }, { status: 404 });
  }

  const banner = htmlEscape(MODE_LABELS[state.mode]);
  // Only same-origin requests may be executed from the UI; browsers send the real
  // sp_admin_session cookie automatically (never displayed or stored by Swagger UI).
  const submitMethods = JSON.stringify(state.tryItOutMethods);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>StudyPalaceHub API — Swagger UI</title>
  <link rel="stylesheet" href="/api/docs/static/swagger-ui.css" />
  <link rel="icon" type="image/png" href="/api/docs/static/favicon-32x32.png" />
  <style>
    body { margin: 0; background: #fafafa; }
    #docs-banner { font: 14px/1.5 system-ui, sans-serif; padding: 10px 16px; background: #fff3cd; border-bottom: 1px solid #eadfb7; color: #664d03; }
    #docs-banner strong { color: #433102; }
  </style>
</head>
<body>
  <div id="docs-banner"><strong>API documentation</strong> — ${banner} Authentication reuses your existing admin session cookie; <a href="/admin/login">sign in to the admin dashboard</a> first for authenticated endpoints.</div>
  <div id="swagger-ui"></div>
  <script src="/api/docs/static/swagger-ui-bundle.js" defer></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: "/api/openapi.json",
        dom_id: "#swagger-ui",
        docExpansion: "none",
        filter: true,
        displayRequestDuration: true,
        withCredentials: true,
        persistAuthorization: false,
        tryItOutEnabled: ${submitMethods.length > 0},
        supportedSubmitMethods: ${submitMethods},
      });
    };
  </script>
</body>
</html>`;

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
    },
  });
}
