import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { apiError } from "@/lib/cms/auth";

/**
 * Fixed-window request limit stored in PostgreSQL (table cms_rate_limits, migration 0016), so the limit holds across
 * every serverless instance. Per-instance memory would not. One atomic upsert per call; the window restarts when it
 * has elapsed. Callers pass a bucket that names the action and the principal (e.g. "media-upload:<admin id>").
 *
 * Fails closed: a database error propagates, and the route answers 503 instead of skipping the limit.
 */
export async function consumeRateLimit(bucket: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  if (!Number.isInteger(limit) || limit < 1 || !Number.isInteger(windowSeconds) || windowSeconds < 1) throw new Error("Invalid rate limit");
  const [row] = await getDb().execute(sql<{ hits: number; window_start: Date }>`
    insert into public.cms_rate_limits (bucket, window_start, hits) values (${bucket}, now(), 1)
    on conflict (bucket) do update set
      window_start = case when cms_rate_limits.window_start <= now() - make_interval(secs => ${windowSeconds}) then now() else cms_rate_limits.window_start end,
      hits = case when cms_rate_limits.window_start <= now() - make_interval(secs => ${windowSeconds}) then 1 else cms_rate_limits.hits + 1 end
    returning hits, window_start
  `);
  const hits = Number(row.hits);
  const windowStart = new Date(row.window_start as unknown as string).getTime();
  const retryAfterSeconds = Math.max(1, Math.ceil((windowStart + windowSeconds * 1000 - Date.now()) / 1000));
  return { allowed: hits <= limit, retryAfterSeconds };
}

/**
 * Route helper: null when the request may proceed; otherwise a 429 (with Retry-After) or 503 (store unavailable).
 * The limit is applied before any file is read, so a flood of uploads cannot reach storage.
 */
export async function rateLimitResponse(bucket: string, limit: number, windowSeconds: number): Promise<NextResponse | null> {
  try {
    const result = await consumeRateLimit(bucket, limit, windowSeconds);
    if (result.allowed) return null;
    const response = apiError("Too many requests; wait a few minutes and try again", 429);
    response.headers.set("Retry-After", String(result.retryAfterSeconds));
    return response;
  } catch (error) {
    console.error("CMS rate limit unavailable", error instanceof Error ? error.message : "Unknown error");
    return apiError("Media service temporarily unavailable; try again shortly", 503);
  }
}

/** Media writes (uploads, direct-upload authorisations and registrations, replacements), per administrator. */
export const MEDIA_WRITE_LIMIT = { limit: 120, windowSeconds: 15 * 60 };
