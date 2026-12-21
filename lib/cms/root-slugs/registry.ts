/**
 * Global ownership of root-level ("/{slug}") URLs across every individual public content type.
 *
 * No registry table (schema changes need owner approval, AGENTS.md §4): ownership is derived from the existing slug
 * columns (each already unique within its own table). Cross-type uniqueness is enforced by `claimRootSlug`, which
 * every slug-writing transaction calls while holding a per-slug transaction advisory lock, so two concurrent claims
 * of the same slug are serialized and the second one sees the first.
 *
 * Resolution is strict: a root URL renders only when exactly ONE record (any status — a draft reserves its slug)
 * owns the slug and that record is public. Existing cross-type collisions therefore never pick a winner; those
 * records keep their previous URLs until an administrator gives one of them a unique slug.
 */
import { sql, type SQL } from "drizzle-orm";
import { getDb } from "@/drizzle";
import { ROOT_SLUG_PATTERN, ROOT_SLUG_TYPE_LABELS, RESERVED_ROOT_SLUGS, rootPath, rootSlugProblem, type RootSlugType } from "@/lib/cms/root-slugs/rules";
import { liveLegacyBlogSlugs } from "@/lib/cms/blogs/live";
import { publicDataFailure } from "@/lib/cms/public-data";
import type { DbReader } from "@/lib/cms/homepage/page";

export type RootSlugOwner = { type: RootSlugType | "blog-legacy"; id: string; title: string; isPublic: boolean };
type Executor = { execute: (query: SQL) => PromiseLike<ArrayLike<Record<string, unknown>> | Iterable<Record<string, unknown>>> };

/** Thrown when a slug cannot be claimed; `message` is safe to show to administrators. */
export class RootSlugConflictError extends Error {
  readonly status = 409;
  constructor(message: string) { super(message); this.name = "RootSlugConflictError"; }
}

const OWNERS_SQL = (slug: string) => sql`
  select 'university' as type, u.id::text as id, u.name as title, (u.published and c.is_active) as is_public
    from universities u join countries c on c.id = u.country_id where u.slug = ${slug}
  union all
  select 'country', id::text, name, is_active from countries where slug = ${slug}
  union all
  select 'country-post', p.id::text, p.title, (p.status = 'published' and coalesce(c.is_active, false) and (p.published_at is null or p.published_at <= now()))
    from cms_pages p left join countries c on c.id = p.country_id where p.content_type = 'post' and p.slug = ${slug}
  union all
  select 'blog', id::text, title, (status = 'published' and published is not null) from cms_blog_posts where slug = ${slug}
  union all
  select 'event', id::text, title, (status = 'published') from cms_events where slug = ${slug}
  union all
  select 'gallery-album', a.id::text, a.title, (a.status = 'published' and g.is_visible)
    from cms_gallery_albums a join cms_gallery_categories g on g.id = a.category_id where a.slug = ${slug}`;

const rowsOf = (result: ArrayLike<Record<string, unknown>> | Iterable<Record<string, unknown>>) => Array.from(result as Iterable<Record<string, unknown>>);

/** Every database record (any status) whose slug equals `slug`. */
export async function findRootSlugOwners(slug: string, executor: Executor = getDb()): Promise<RootSlugOwner[]> {
  const rows = rowsOf(await executor.execute(OWNERS_SQL(slug)));
  return rows.map((row) => ({ type: row.type as RootSlugType, id: String(row.id), title: String(row.title ?? ""), isPublic: row.is_public === true }));
}

/** The record a root URL renders, or null (unknown, reserved, colliding or not public). Throws on a database error (never a false 404). */
export async function resolveRootSlug(slug: string): Promise<RootSlugOwner | null> {
  if (!ROOT_SLUG_PATTERN.test(slug) || RESERVED_ROOT_SLUGS.has(slug) || slug.length > 160) return null;
  try {
    const owners = await findRootSlugOwners(slug);
    // Original Blog articles (code-defined or Website Pages rows) that no Blog CMS record has taken over.
    const legacy = (await liveLegacyBlogSlugs()).has(slug) && !owners.some((owner) => owner.type === "blog");
    const all: RootSlugOwner[] = legacy ? [...owners, { type: "blog-legacy", id: `legacy:${slug}`, title: "", isPublic: true }] : owners;
    return all.length === 1 && all[0].isPublic ? all[0] : null;
  } catch (error) {
    publicDataFailure("resolveRootSlug", error);
  }
}

/** True when `/{slug}` renders exactly this record — the precondition for a permanent redirect to it. */
export async function isRootCanonical(slug: string, type: RootSlugOwner["type"], id?: string): Promise<boolean> {
  const owner = await resolveRootSlug(slug);
  return Boolean(owner && owner.type === type && (id === undefined || owner.id === id));
}

/** Slugs owned by more than one database record (any status). Used to keep colliding records off root links. */
export async function ambiguousRootSlugs(executor: Executor = getDb()): Promise<Set<string>> {
  try {
    const rows = rowsOf(await executor.execute(sql`
      select slug from (
        select slug from universities union all select slug from countries
        union all select slug from cms_pages where content_type = 'post'
        union all select slug from cms_blog_posts union all select slug from cms_events
        union all select slug from cms_gallery_albums
      ) s group by slug having count(*) > 1`));
    return new Set(rows.map((row) => String(row.slug)));
  } catch (error) {
    publicDataFailure("ambiguousRootSlugs", error);
  }
}

/**
 * Validate that `slug` may be (or stay) the URL of record `self`, inside the caller's write transaction.
 * Takes a per-slug advisory lock held until that transaction ends. Throws RootSlugConflictError otherwise.
 * `allowExistingCollision` keeps unchanged legacy collisions editable (no rename is forced on ordinary edits).
 */
export async function claimRootSlug(tx: Executor & DbReader, slug: string, self: { type: RootSlugType; id?: string | null }, options: { allowExistingCollision?: boolean } = {}) {
  const problem = rootSlugProblem(slug);
  if (problem) throw new RootSlugConflictError(problem);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('studypalace-root-slug'), hashtext(${slug}))`);
  const others = (await findRootSlugOwners(slug, tx)).filter((owner) => !(owner.type === self.type && owner.id === self.id));
  if (others.length && !options.allowExistingCollision) {
    const [other] = others;
    throw new RootSlugConflictError(`The URL /${slug} is already used by the ${ROOT_SLUG_TYPE_LABELS[other.type as RootSlugType] ?? "page"} “${other.title || other.id}”. Choose a different URL slug.`);
  }
  if (!others.length && self.type !== "blog" && (await liveLegacyBlogSlugs(tx)).has(slug)) {
    throw new RootSlugConflictError(`The URL /${slug} is already used by an original Blog article. Choose a different URL slug.`);
  }
  const redirect = rowsOf(await tx.execute(sql`select new_path from cms_page_redirects where old_path = ${rootPath(slug)} limit 1`))[0];
  if (redirect && !(await redirectBelongsTo(tx, String(redirect.new_path), self))) {
    throw new RootSlugConflictError(`The URL /${slug} still redirects to ${String(redirect.new_path)} (a previous address). Remove that redirect before reusing the URL.`);
  }
}

/** A root redirect whose target is the record itself (renaming back to an old slug) does not block the claim. */
async function redirectBelongsTo(tx: Executor, target: string, self: { type: RootSlugType; id?: string | null }) {
  if (!self.id || !target.startsWith("/") || target.indexOf("/", 1) !== -1) return false;
  const owners = await findRootSlugOwners(target.slice(1), tx);
  return owners.some((owner) => owner.type === self.type && owner.id === self.id);
}

/**
 * Record a published slug change as a permanent root redirect old → new, re-pointing earlier redirects at the new
 * address (no chains) and dropping any redirect FROM the new address (no loops when renaming back).
 */
export async function recordRootSlugChange(tx: Executor, oldSlug: string, newSlug: string, adminId: string | null, pageId: string | null = null) {
  if (!oldSlug || oldSlug === newSlug) return;
  const from = rootPath(oldSlug); const to = rootPath(newSlug);
  await tx.execute(sql`delete from cms_page_redirects where old_path = ${to}`);
  await tx.execute(sql`update cms_page_redirects set new_path = ${to} where new_path = ${from}`);
  await tx.execute(sql`insert into cms_page_redirects (old_path, new_path, page_id, created_by) values (${from}, ${to}, ${pageId}, ${adminId})
    on conflict (old_path) do update set new_path = excluded.new_path`);
}

/** Permanent redirect target stored for a root path (`/{slug}`), limited to local single-segment or known paths. */
export async function rootRedirectTarget(slug: string): Promise<string | null> {
  if (!ROOT_SLUG_PATTERN.test(slug)) return null;
  try {
    const visited = new Set<string>([rootPath(slug)]);
    let current = rootPath(slug);
    for (let hop = 0; hop < 5; hop += 1) {
      const row = rowsOf(await getDb().execute(sql`select new_path from cms_page_redirects where old_path = ${current} limit 1`))[0];
      const next = row ? String(row.new_path) : null;
      if (!next || visited.has(next)) break;
      visited.add(next); current = next;
    }
    return current !== rootPath(slug) && isLocalPath(current) ? current : null;
  } catch (error) { publicDataFailure("rootRedirectTarget", error); }
}

/**
 * Root redirect for a legacy address of a specific content type: followed only when the redirect ends at a root URL
 * that currently renders a record of one of `types` (a legacy /universities/x never lands on an unrelated article).
 */
export async function typedRootRedirect(slug: string, types: ReadonlyArray<RootSlugOwner["type"]>): Promise<string | null> {
  const target = await rootRedirectTarget(slug);
  if (!target || target.indexOf("/", 1) !== -1) return null;
  const owner = await resolveRootSlug(target.slice(1));
  return owner && types.includes(owner.type) ? target : null;
}

/** Same-site absolute path only: no scheme, no protocol-relative `//host`, no backslashes (open-redirect guard). */
export const isLocalPath = (value: string) => value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") && !/[\u0000-\u001f]/.test(value);

/** Append the request's query string to a redirect target (old links keep their tracking parameters). */
export function withQuery(path: string, searchParams: Record<string, string | string[] | undefined> | undefined): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams ?? {})) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, item);
  }
  const text = query.toString();
  return text ? `${path}${path.includes("?") ? "&" : "?"}${text}` : path;
}
