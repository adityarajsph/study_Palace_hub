// Root-slug ownership guard for scripts/seed-legacy-posts.mjs. It applies the CMS rule (lib/cms/root-slugs/registry.ts
// `claimRootSlug`) to the seed and does not implement a second collision system.
// Load the registry with: node --import tsx --import ./scripts/lib/image-stub-register.mjs (the registry's import
// graph reaches lib/blogPosts.ts, which has static image imports).
import { PgDialect } from "drizzle-orm/pg-core";

const dialect = new PgDialect();

/** Adapts a postgres.js transaction (`sql.begin` callback argument) to the registry's drizzle `Executor`. */
export const postgresExecutor = (tx) => ({
  execute: (query) => {
    const { sql, params } = dialect.sqlToQuery(query);
    return tx.unsafe(sql, params);
  },
});

/**
 * Decide what the seed may do with a legacy country post, inside the seed's transaction. Takes the registry's
 * per-slug advisory lock (held until the transaction ends), like every CMS slug write.
 * - existingId null:  "insert" only when no other record owns the slug.
 * - existingId set:   "existing" (the repair or skip path) only when that post is the slug's sole owner.
 * - otherwise:        "skip", with the registry's explanation. Existing records are never renamed or overwritten.
 * Errors other than an ownership conflict (database errors) are rethrown so the seed transaction rolls back.
 */
export async function planLegacyPost(registry, executor, slug, existingId) {
  try {
    await registry.claimRootSlug(executor, slug, { type: "country-post", id: existingId ?? null });
    return { action: existingId ? "existing" : "insert" };
  } catch (error) {
    if (!(error instanceof registry.RootSlugConflictError)) throw error;
    return { action: "skip", reason: error.message };
  }
}

/** One-line operator message for a skipped entry. */
export const collisionMessage = (slug, existingId, reason) =>
  `SKIPPED legacy post /${slug}${existingId ? ` (existing post ${existingId} left unchanged)` : " (not inserted)"}: ${reason} ` +
  "Resolve it in the CMS: give one record a unique slug (claimRootSlug + recordRootSlugChange keep the old URL redirecting).";
