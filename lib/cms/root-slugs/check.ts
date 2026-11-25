/**
 * Read-only slug availability for the CMS URL panel (components/cms/RootUrlPanel.tsx). Advisory only: the write
 * APIs re-check with `claimRootSlug` under a lock, so a slug shown as available can still be refused on save.
 */
import { sql } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { findRootSlugOwners } from "@/lib/cms/root-slugs/registry";
import { liveLegacyBlogSlugs } from "@/lib/cms/blogs/live";
import { RESERVED_ROOT_SLUGS, ROOT_SLUG_TYPE_LABELS, rootPath, rootSlugProblem, type RootSlugType } from "@/lib/cms/root-slugs/rules";

/** available · current (this record's own saved slug) · taken · reserved · invalid · shared (pre-existing collision, own slug) · redirect (still redirects elsewhere). */
export type RootSlugState = "available" | "current" | "taken" | "reserved" | "invalid" | "shared" | "redirect";

export type RootSlugStatus = {
  slug: string;
  path: string;
  /** null = the slug can be saved for this record. */
  problem: string | null;
  state: RootSlugState;
  /** The record's own current slug (no change). */
  current: boolean;
  /** Earlier addresses that permanently redirect to this record's saved URL. */
  redirects: Array<{ oldPath: string; createdAt: string }>;
};

export async function rootSlugStatus(slug: string, self: { type: RootSlugType; id: string | null; savedSlug?: string | null }): Promise<RootSlugStatus> {
  const path = rootPath(slug);
  const db = getDb();
  const rows = (result: unknown) => Array.from(result as Iterable<Record<string, unknown>>);
  const savedPath = self.savedSlug ? rootPath(self.savedSlug) : null;
  const redirects = savedPath
    ? rows(await db.execute(sql`select old_path, created_at from cms_page_redirects where new_path = ${savedPath} order by created_at desc limit 50`))
      .map((row) => ({ oldPath: String(row.old_path), createdAt: new Date(String(row.created_at)).toISOString() }))
    : [];
  const format = rootSlugProblem(slug);
  if (format) return { slug, path, problem: format, state: RESERVED_ROOT_SLUGS.has(slug) ? "reserved" : "invalid", current: false, redirects };
  const owners = (await findRootSlugOwners(slug, db)).filter((owner) => !(owner.type === self.type && owner.id === self.id));
  const current = Boolean(self.savedSlug && self.savedSlug === slug);
  // An unchanged slug that already collides (pre-migration data) stays saveable, but is reported.
  if (owners.length) {
    const [other] = owners;
    const label = ROOT_SLUG_TYPE_LABELS[other.type as RootSlugType] ?? "page";
    return { slug, path, current, redirects, state: current ? "shared" : "taken", problem: current
      ? `This URL is shared with the ${label} “${other.title}”, so neither page is published at ${path} yet. Choose a unique slug to move this page to ${path}.`
      : `The URL ${path} is already used by the ${label} “${other.title}”.` };
  }
  if (self.type !== "blog" && (await liveLegacyBlogSlugs()).has(slug)) return { slug, path, current, redirects, state: "taken", problem: `The URL ${path} is already used by an original Blog article.` };
  const [redirect] = rows(await db.execute(sql`select new_path from cms_page_redirects where old_path = ${path} limit 1`));
  if (redirect && String(redirect.new_path) !== savedPath) return { slug, path, current, redirects, state: "redirect", problem: `The URL ${path} still redirects to ${String(redirect.new_path)} (a previous address).` };
  return { slug, path, problem: null, state: current ? "current" : "available", current, redirects };
}
