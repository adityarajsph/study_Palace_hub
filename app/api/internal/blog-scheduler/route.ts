import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { apiError } from "@/lib/cms/auth";
import { runDueBlogSchedules } from "@/lib/cms/blogs/scheduler";
import { scheduledPublishingEnabled } from "@/lib/cms/scheduling";

/**
 * Scheduled Blog publication (cron). Disabled (404) unless BLOG_SCHEDULER_SECRET is set to at least 32
 * characters; the caller sends `Authorization: Bearer <BLOG_SCHEDULER_SECRET>`. Publishes every due scheduled
 * revision (idempotent; concurrent calls are safe). Production needs an external scheduler calling this route
 * every minute or few minutes.
 */
export const runtime = "nodejs";

export async function POST(request: Request) {
  // Deferred in this release: refused before any secret is read, so nothing can run while the flag is off.
  if (!scheduledPublishingEnabled()) return apiError("Not found", 404);
  const secret = process.env.BLOG_SCHEDULER_SECRET ?? "";
  if (secret.length < 32) return apiError("Not found", 404);
  const supplied = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  const expected = Buffer.from(secret);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return apiError("Unauthorized", 401);
  try {
    const outcomes = await runDueBlogSchedules();
    return NextResponse.json({ data: { processed: outcomes.length, outcomes } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Blog scheduler failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Processing failed", 500);
  }
}
