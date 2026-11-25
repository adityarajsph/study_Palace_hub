import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { apiError } from "@/lib/cms/auth";
import { processLeadNotifications } from "@/lib/leads/notifications";

/**
 * Scheduled retry of lead email notifications (cron). Disabled (404) unless LEADS_CRON_SECRET is set
 * to at least 32 characters; the caller sends `Authorization: Bearer <LEADS_CRON_SECRET>`.
 * Processes due notifications (new, failed with backoff elapsed, or waiting for configuration).
 */
export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.LEADS_CRON_SECRET ?? "";
  if (secret.length < 32) return apiError("Not found", 404);
  const supplied = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  const expected = Buffer.from(secret);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return apiError("Unauthorized", 401);
  try {
    const result = await processLeadNotifications({ limit: 25 });
    return NextResponse.json({ data: result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Lead notification cron failed", error instanceof Error ? error.message : "Unknown error");
    return apiError("Processing failed", 500);
  }
}
