import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { apiError } from "@/lib/cms/auth";
import { runDueEventSchedules } from "@/lib/cms/events/workflow";
import { revalidateEventPaths } from "@/lib/cms/events/api";
import { scheduledPublishingEnabled } from "@/lib/cms/scheduling";

/**
 * Scheduled Event publication (cron). Disabled (404) unless EVENT_SCHEDULER_SECRET is set to at least 32 characters;
 * the caller sends `Authorization: Bearer <EVENT_SCHEDULER_SECRET>`. Publishes every due schedule through the normal
 * publication service (idempotent; concurrent calls are safe). Production needs an external scheduler calling this
 * route every few minutes; nothing runs automatically without that configuration.
 */
export const runtime = "nodejs";

export async function POST(request: Request) {
  // Deferred in this release: refused before any secret is read, so nothing can run while the flag is off.
  if (!scheduledPublishingEnabled()) return apiError("Not found", 404);
  const secret = process.env.EVENT_SCHEDULER_SECRET ?? "";
  if (secret.length < 32) return apiError("Not found", 404);
  const supplied = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  const expected = Buffer.from(secret);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return apiError("Unauthorized", 401);
  try {
    const outcomes = await runDueEventSchedules();
    const published = outcomes.filter((item) => item.outcome === "published");
    if (published.length) revalidateEventPaths(published.map((item) => item.id));
    return NextResponse.json({ data: { processed: outcomes.length, published: published.length, outcomes } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Event scheduler failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Processing failed", 500);
  }
}
