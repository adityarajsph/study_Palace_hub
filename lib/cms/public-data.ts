/**
 * Failure handling for public-site database reads.
 *
 * A failed read must never look like legitimate content: returning `[]` / `null` on a database error renders an empty
 * listing, the built-in page or a 404 as if that were the published state, and Incremental Static Regeneration then
 * caches that page. Public loaders therefore log a safe summary and throw `PublicDataUnavailableError`:
 * - request time: the route answers 500 through `app/(site)/error.tsx` (never cached, never a 404);
 * - ISR revalidation: Next keeps serving the last good page;
 * - build time (prerendered pages): the build fails instead of shipping fallback content.
 * "No published record" is not an error and still returns null, so built-in defaults keep working where intended.
 */
export class PublicDataUnavailableError extends Error {
  constructor(context: string) {
    super(`Public content is temporarily unavailable (${context})`);
    this.name = "PublicDataUnavailableError";
  }
}

/** Messages naming a host, address, port, user or URL (connection errors) are never logged; the code is enough. */
const CONNECTION_DETAIL = /:\/\/|@|\b\d{1,3}(?:\.\d{1,3}){3}\b|:\d{2,5}\b|\bfor user\b|\bhost\b|\.(?:tech|com|net|io|app)\b/i;

/**
 * One-line description of a database/driver error for server logs: error name and SQLSTATE / errno code (e.g.
 * 28P01 wrong password, 3D000 unknown database, 42P01 missing table, ENOTFOUND unknown host), plus the message only
 * when it carries no connection detail (e.g. `relation "cms_pages" does not exist`, `DATABASE_URL is not configured`).
 */
export function databaseErrorSummary(error: unknown): string {
  if (!(error instanceof Error)) return "Unknown error";
  // Drizzle wraps the driver error ("Failed query: <sql> params: …"); describe the driver error, never the SQL/params.
  let root: Error = error;
  for (let depth = 0; depth < 5 && root.cause instanceof Error; depth += 1) root = root.cause;
  const code = (root as { code?: unknown }).code;
  const message = root.message.slice(0, 300);
  const withheld = CONNECTION_DETAIL.test(message) ? " (message withheld: connection detail)" : /^Failed query:/.test(message) ? " (query withheld)" : null;
  return `${root.name}${typeof code === "string" ? ` [${code}]` : ""}${withheld ?? `: ${message}`}`;
}

/** Logs a failed public read (Vercel/runtime logs) and throws, so the failure is never rendered as content. */
export function publicDataFailure(context: string, error: unknown): never {
  if (error instanceof PublicDataUnavailableError) throw error;
  console.error(`[public-data] ${context} failed: ${databaseErrorSummary(error)}`);
  throw new PublicDataUnavailableError(context);
}
