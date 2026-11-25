/**
 * Scheduled Blog publication. Run by the protected internal endpoint (app/api/internal/blog-scheduler) from an
 * external scheduler (cron / platform job) — never by a browser tab. Each due post is claimed with
 * FOR UPDATE SKIP LOCKED (concurrent workers never publish the same post), published from the EXACT scheduled
 * revision in its own transaction, and cleared, so re-running is idempotent. Failures are stored on the post
 * (`schedule_error`) and the post is skipped until an editor reschedules it.
 */
import { and, asc, eq, isNull, lte, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/drizzle";
import { cmsAuditLogs, cmsBlogPosts } from "@/drizzle/schema";
import { articleSchema } from "@/lib/cms/blogs/validation";
import { publishRevision, versionSnapshot } from "@/lib/cms/blogs/workflow";
import { blogPath } from "@/lib/cms/blogs/seo";
import { rootSlugProblem } from "@/lib/cms/blogs/api";
import type { BlogArticle } from "@/lib/cms/blogs/public";

export type ScheduleOutcome = { id: string; slug: string; result: "published" | "failed"; error?: string };

export async function runDueBlogSchedules(now = new Date(), limit = 25): Promise<ScheduleOutcome[]> {
  const outcomes: ScheduleOutcome[] = [];
  for (let i = 0; i < limit; i += 1) {
    const outcome = await getDb().transaction(async (tx) => {
      const [row] = await tx.select().from(cmsBlogPosts)
        .where(and(lte(cmsBlogPosts.scheduledFor, now), isNull(cmsBlogPosts.scheduleError)))
        .orderBy(asc(cmsBlogPosts.scheduledFor)).limit(1).for("update", { skipLocked: true });
      if (!row || row.scheduledVersion === null) return null;
      const fail = async (error: string): Promise<ScheduleOutcome> => {
        await tx.update(cmsBlogPosts).set({ scheduleError: error.slice(0, 500), updatedAt: sql`now()` }).where(eq(cmsBlogPosts.id, row.id));
        await tx.insert(cmsAuditLogs).values({ adminId: null, action: "blog.schedule_failed", entityType: "blog", entityId: row.id, newValues: { slug: row.slug, scheduledVersion: row.scheduledVersion, error: error.slice(0, 200) } });
        return { id: row.id, slug: row.slug, result: "failed", error };
      };
      const snapshot = await versionSnapshot(tx, row.id, row.scheduledVersion);
      if (!snapshot) return fail("The scheduled revision no longer exists");
      const parsed = articleSchema.safeParse(snapshot);
      if (!parsed.success) return fail("The scheduled revision is not valid any more");
      const article = parsed.data as unknown as BlogArticle;
      if (!article.category.trim() || !article.author.trim()) return fail("The scheduled revision has no category or author");
      // Slug collision with another published article: never overwrite it.
      const [clash] = await tx.select({ id: cmsBlogPosts.id }).from(cmsBlogPosts).where(and(eq(cmsBlogPosts.slug, article.slug), sql`${cmsBlogPosts.id} <> ${row.id}`)).limit(1);
      if (clash) return fail("Another article uses this slug");
      // Root-level URL: no other content type, reserved route or redirect may own it.
      const rootProblem = await rootSlugProblem(tx, article.slug, row.id);
      if (rootProblem) return fail(rootProblem);
      if (row.slug !== article.slug) await tx.update(cmsBlogPosts).set({ slug: article.slug }).where(eq(cmsBlogPosts.id, row.id));
      const saved = await publishRevision(tx, row, article, row.scheduledVersion, row.scheduledBy, "schedule");
      return { id: row.id, slug: saved.slug, result: "published" as const, previousSlug: row.slug };
    });
    if (!outcome) break;
    outcomes.push({ id: outcome.id, slug: outcome.slug, result: outcome.result, ...("error" in outcome && outcome.error ? { error: outcome.error } : {}) });
    if (outcome.result === "published") {
      revalidatePath("/collections/blog"); revalidatePath(blogPath(outcome.slug));
      if ("previousSlug" in outcome && outcome.previousSlug !== outcome.slug) revalidatePath(blogPath(String(outcome.previousSlug)));
    }
  }
  return outcomes;
}
