import { createReadStream, existsSync, statSync } from "node:fs";
import { Readable } from "node:stream";
import path from "node:path";
import { NextResponse } from "next/server";
import { apiDocsState } from "@/lib/openapi/spec";

export const runtime = "nodejs";

// Exact allow-list of swagger-ui-dist files served same-origin (no traversal, no wildcard reads).
const ALLOWED: Record<string, string> = {
  "swagger-ui-bundle.js": "application/javascript; charset=utf-8",
  "swagger-ui.css": "text/css; charset=utf-8",
  "favicon-16x16.png": "image/png",
  "favicon-32x32.png": "image/png",
};

const DIST = path.join(process.cwd(), "node_modules", "swagger-ui-dist");

/** GET /api/docs/static/<file> — self-hosted Swagger UI assets (CSP: script-src 'self'). */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string[] }> }) {
  const state = apiDocsState();
  if (!state.enabled) return NextResponse.json({ error: { message: "Not found" } }, { status: 404 });
  if (state.requireAdminSession && !(await verifyAdminSafe())) {
    return NextResponse.json({ error: { message: "Not found" } }, { status: 404 });
  }
  const { file } = await params;
  const name = file.join("/");
  const contentType = ALLOWED[name];
  if (!contentType) return NextResponse.json({ error: { message: "Not found" } }, { status: 404 });
  const filePath = path.join(DIST, name);
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    return NextResponse.json({ error: { message: "Not found" } }, { status: 404 });
  }
  const stream = Readable.toWeb(createReadStream(filePath)) as ReadableStream;
  return new NextResponse(stream, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function verifyAdminSafe(): Promise<boolean> {
  try {
    const { verifyAdmin } = await import("@/lib/cms/auth");
    return Boolean(await verifyAdmin());
  } catch {
    return false;
  }
}
