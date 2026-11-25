// Moves existing LOCAL CMS media (cms_media rows with storage_provider = 'local') to Cloudinary.
// Plan: work/cloudinary-storage/MIGRATION_PLAN.md. Default mode is a read-only dry run.
//
//   node --env-file=<env> --import tsx scripts/migrate-media-to-cloudinary.mts --source <dir> [mode] [options]
//
// Modes (exactly one; default --dry-run):
//   --dry-run      read-only: resolves every referenced file, checksums it, maps it to its Cloudinary key, counts
//                  references in every text/JSON column, lists unowned files. No upload, no database write.
//   --upload-only  uploads + verifies every file (Option A). No database write; pages keep using local files.
//   --apply        uploads + verifies, then per media row, in ONE transaction: rewrites the exact old URLs to the
//                  verified Cloudinary URLs in every text/JSON content column, then switches the cms_media row.
//   --rollback     reverses --apply for rows recorded in the state file (Cloudinary copies are kept).
// Options:
//   --source <dir>         folder holding public/uploads/cms/ and storage/cms-private/ (project root or the
//                          extracted media backup). Files are read only; nothing is ever deleted.
//   --state <file>         progress file (default work/cloudinary-storage/media-migration-state.json)
//   --confirm-db <name@host>  required by --apply / --rollback; must equal the connected database and host
//   --only <uuid>          limit to one media id
//   --skip-cdn-check       skip the HTTPS fetch checks (allowed only against a local mock upload_prefix)
//
// Safety: uploads never overwrite (an existing asset is reused only if its size and MD5 match the local file);
// a row's database update runs only after all of its files are verified; the row is locked and must still hold
// the old local key; rows whose URL is embedded inside an absolute URL are refused; audit logs, leads, admin and
// registration tables are never rewritten; every step is recorded so a re-run resumes. Secrets are never printed.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { cloudinaryKey, parseCloudinaryKey } from "@/lib/cms/storage-cloudinary";
import { CLOUDINARY_DELIVERY_ORIGIN, cloudinaryCloudName } from "@/lib/cms/cloudinary-url";
import { sniffCmsDocument, sniffCmsImage } from "@/lib/cms/media";
import { contentColumns, findReferences, rewrite, type Column, type Q, type References } from "./lib/media-references.mjs";

type Mode = "dry-run" | "upload-only" | "apply" | "rollback";
type Role = "main" | "thumb" | "original";
type Item = { role: Role; localKey: string; localPath: string; oldUrl: string | null; cloudKey: string; mime: string; size?: number; sha256?: string; md5?: string; problem?: string };
type AssetState = { cloudKey: string; sha256: string; url: string; verifiedAt: string };
type RowState = { assets: Record<string, AssetState>; applied?: { at: string; old: Record<string, unknown>; new: Record<string, unknown>; rewrites: Record<string, number> }; rolledBackAt?: string; error?: string };
type State = { version: 1; target?: string; rows: Record<string, RowState> };

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(name);
const option = (name: string) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const modes = (["dry-run", "upload-only", "apply", "rollback"] as const).filter((m) => flag(`--${m}`));
if (modes.length > 1) fail("Choose one mode");
const mode: Mode = modes[0] ?? "dry-run";
const root = path.resolve(process.cwd());
const source = option("--source") ? path.resolve(option("--source")!) : undefined;
const statePath = path.resolve(option("--state") ?? path.join(root, "work/cloudinary-storage/media-migration-state.json"));
const reportPath = path.join(path.dirname(statePath), `media-migration-${mode}-report.json`);
const only = option("--only");
const skipCdnCheck = flag("--skip-cdn-check");

function fail(message: string): never { console.error(`ERROR: ${message}`); process.exit(1); }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILE_KEY = "(?:universities/[a-z0-9-]+/[a-z0-9-]+/)?[0-9a-f-]{36}(?:-thumb|-original)?\\.(?:jpg|png|webp|avif|gif|svg|pdf)";
const LOCAL_KEY = new RegExp(`^(?:private/)?${FILE_KEY}$`, "i");
const MIME_BY_EXT: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif", gif: "image/gif", svg: "image/svg+xml", pdf: "application/pdf" };

if (only && !UUID.test(only)) fail("--only must be a media uuid");
if (!source) fail("--source <dir> is required (project root or extracted media backup)");
if (!existsSync(path.join(source, "public/uploads/cms"))) fail("--source has no public/uploads/cms folder");
const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) fail("DATABASE_URL is not set");

// ---- state -------------------------------------------------------------------------------------------------
function loadState(): State {
  if (!existsSync(statePath)) return { version: 1, rows: {} };
  const parsed = JSON.parse(readFileSync(statePath, "utf8")) as State;
  if (parsed.version !== 1 || typeof parsed.rows !== "object") fail("State file is not a media migration state file");
  return parsed;
}
function saveState(state: State) {
  mkdirSync(path.dirname(statePath), { recursive: true });
  const tmp = `${statePath}.tmp`;
  writeFileSync(tmp, JSON.stringify(state, null, 2));
  renameSync(tmp, statePath);
}

// ---- local files -------------------------------------------------------------------------------------------
function localPathOf(key: string) {
  if (!LOCAL_KEY.test(key)) throw new Error("not a valid local media key");
  const isPrivate = key.startsWith("private/");
  const base = isPrivate ? path.join(source!, "storage", "cms-private") : path.join(source!, "public", "uploads", "cms");
  const target = path.resolve(base, isPrivate ? key.slice("private/".length) : key);
  if (!target.startsWith(path.resolve(base) + path.sep)) throw new Error("path escapes the media folder");
  return target;
}
const cloudPathOf = (key: string) => (key.startsWith("private/") ? `cms-private/${key.slice("private/".length)}` : `cms/${key}`);
const extOf = (key: string) => key.split(".").pop()!.toLowerCase();

function describe(item: Omit<Item, "cloudKey" | "localPath"> & { cloudKey?: string; localPath?: string }): Item {
  const out = { ...item, cloudKey: item.cloudKey ?? "", localPath: item.localPath ?? "" } as Item;
  try {
    out.localPath = localPathOf(item.localKey);
    out.cloudKey = cloudinaryKey(cloudPathOf(item.localKey), item.mime);
    if (!existsSync(out.localPath)) { out.problem = "local file missing"; return out; }
    const bytes = readFileSync(out.localPath);
    out.size = bytes.length;
    out.sha256 = createHash("sha256").update(bytes).digest("hex");
    out.md5 = createHash("md5").update(bytes).digest("hex");
    const sniffed = sniffCmsImage(bytes) ?? sniffCmsDocument(bytes);
    const ext = extOf(item.localKey);
    if (!sniffed || (sniffed.extension !== ext)) out.problem = `content does not match .${ext}`;
  } catch (error) { out.problem = error instanceof Error ? error.message : String(error); }
  return out;
}

function listFiles(dir: string, prefix = ""): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, `${prefix}${name}/`) : [`${prefix}${name}`];
  });
}

// ---- Cloudinary --------------------------------------------------------------------------------------------
function credentials() {
  const cloud_name = cloudinaryCloudName();
  const api_key = process.env.CLOUDINARY_API_KEY?.trim();
  const api_secret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloud_name || !api_key || !api_secret) fail("CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET must be set");
  return { cloud_name, api_key, api_secret, secure: true };
}
const usingMock = () => /upload_prefix=http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(process.env.CLOUDINARY_URL ?? "");
const httpCode = (error: unknown) => (typeof error === "object" && error && "http_code" in error ? Number((error as { http_code: unknown }).http_code) : (typeof error === "object" && error && "error" in error ? Number(((error as { error: { http_code?: unknown } }).error)?.http_code) : NaN));
const safeError = (action: string, error: unknown) => new Error(`Cloudinary ${action} failed${Number.isFinite(httpCode(error)) ? ` (HTTP ${httpCode(error)})` : ""}`);

function expectedPublicUrl(cloud: string, key: string, version: number | string) {
  const t = parseCloudinaryKey(key);
  const file = t.resourceType === "raw" ? t.publicId : `${t.publicId}.${t.extension}`;
  return `${CLOUDINARY_DELIVERY_ORIGIN}/${cloud}/${t.resourceType}/${t.deliveryType}/v${version}/${file}`;
}

/** Uploads (never overwriting) and verifies one file; returns its public URL ("" for a private original). */
async function uploadAndVerify(item: Item): Promise<string> {
  const config = credentials();
  const target = parseCloudinaryKey(item.cloudKey);
  const bytes = readFileSync(item.localPath);
  if (createHash("sha256").update(bytes).digest("hex") !== item.sha256) throw new Error("local file changed during the run");
  let response: UploadApiResponse;
  try {
    response = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({
        ...config, public_id: target.publicId, resource_type: target.resourceType, type: target.deliveryType,
        overwrite: false, unique_filename: false, use_filename: false,
      }, (error, result) => (error || !result ? reject(error ?? new Error("empty response")) : resolve(result)));
      stream.end(bytes);
    });
  } catch (error) { throw safeError("upload", error); }
  // A re-run (or an earlier partial run) finds the asset already there: verify it is byte-identical, never replace it.
  let asset: { bytes?: number; etag?: string; version?: number; format?: string; resource_type?: string; type?: string; public_id?: string } = response;
  if (response.existing) {
    try { asset = await cloudinary.api.resource(target.publicId, { ...config, resource_type: target.resourceType, type: target.deliveryType }); }
    catch (error) { throw safeError("resource lookup", error); }
  }
  if (asset.public_id !== target.publicId || asset.resource_type !== target.resourceType || asset.type !== target.deliveryType) throw new Error("Cloudinary returned a different asset");
  if (asset.bytes !== item.size || asset.etag !== item.md5) throw new Error(`Cloudinary asset differs from the local file (${response.existing ? "existing asset — left untouched" : "new upload"})`);
  if (target.resourceType === "image" && asset.format && asset.format !== target.extension) throw new Error(`Cloudinary detected .${asset.format}, expected .${target.extension}`);
  if (target.deliveryType === "authenticated") {
    if (!skipCdnCheck) {
      const unsigned = await fetch(`${CLOUDINARY_DELIVERY_ORIGIN}/${config.cloud_name}/image/authenticated/${target.publicId}.${target.extension}`);
      if (unsigned.ok) throw new Error("private original is reachable without a signature");
    }
    return "";
  }
  const url = expectedPublicUrl(config.cloud_name, item.cloudKey, asset.version!);
  if (!skipCdnCheck) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`public URL returned HTTP ${res.status}`);
    const served = Buffer.from(await res.arrayBuffer());
    if (createHash("sha256").update(served).digest("hex") !== item.sha256) throw new Error("public URL serves different bytes");
  }
  return url;
}

// ---- database ----------------------------------------------------------------------------------------------
let queryCount = 0;
const startedAt = Date.now();
// `debug` runs once per statement sent: used only to report the real number of database round trips.
const sql = postgres(dbUrl!, { max: 1, prepare: false, onnotice: () => undefined, debug: () => { queryCount += 1; } });
const pool = sql as unknown as Q;

/** Rewrites `from` → `to` only in the columns that reference it (as found under the same lock). */
async function rewriteFound(tx: Q, columns: Column[], found: References, from: string, to: string) {
  return rewrite(tx, columns.filter((c) => found[`${c.table}.${c.column}`]), from, to);
}

// ---- main --------------------------------------------------------------------------------------------------
type MediaRow = { id: string; file_url: string; mime_type: string | null; storage_key: string | null; storage_provider: string; optimization: Record<string, unknown> | null };

async function main() {
  const [identity] = await sql<{ db: string }[]>`select current_database() as db`;
  const host = new URL(dbUrl!).hostname;
  const target = `${identity.db}@${host}`;
  console.log(`mode: ${mode} | database: ${target} | source: ${source}`);
  if ((mode === "apply" || mode === "rollback") && option("--confirm-db") !== target) fail(`--confirm-db must be exactly "${target}"`);
  if (skipCdnCheck && mode !== "dry-run" && !usingMock()) fail("--skip-cdn-check is allowed only against a local mock (CLOUDINARY_URL upload_prefix)");
  const state = loadState();
  if (mode !== "dry-run") {
    if (state.target && state.target !== target) fail(`State file belongs to ${state.target}; use a separate --state for ${target}`);
    state.target = target;
  }
  if (mode === "rollback") return rollback(state);
  if (mode !== "dry-run") credentials();
  // Migration 0015 must be applied first, or every row switch would fail the storage_provider CHECK.
  const [check] = await sql<{ def: string | null }[]>`select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'cms_media_storage_provider_check'`;
  const ready0015 = Boolean(check?.def?.includes("cloudinary"));
  if (mode === "apply" && !ready0015) fail("Migration 0015_cms_media_cloudinary_provider is not applied to this database");
  if (!ready0015) console.log("note: migration 0015 is not applied here yet (required before --apply)");

  const media = await sql<MediaRow[]>`select id, file_url, mime_type, storage_key, storage_provider, optimization from public.cms_media order by created_at, id`;
  const columns = await contentColumns(pool);
  // Every URL of every local row (main file + thumbnail), looked up in ONE statement over all content columns.
  const scope = media.filter((row) => row.storage_provider === "local" && (!only || row.id === only));
  const allRefs = await findReferences(pool, columns, scope.flatMap((row) => [row.file_url, typeof row.optimization?.thumbUrl === "string" ? row.optimization.thumbUrl : ""]));
  const ownedFiles = new Set<string>();
  const report: Record<string, unknown>[] = [];
  const totals = { rows: media.length, local: 0, otherProvider: 0, files: 0, bytes: 0, problems: 0, privateOriginals: 0, pdfs: 0, uploaded: 0, applied: 0, failed: 0, columnsSearched: columns.length, urlsSearched: allRefs.size, queries: 0, durationMs: 0 };

  for (const row of media) {
    if (only && row.id !== only) continue;
    if (row.storage_provider !== "local") { totals.otherProvider += 1; report.push({ id: row.id, status: `skipped (provider ${row.storage_provider})` }); continue; }
    totals.local += 1;
    const opt = row.optimization ?? {};
    const mainKey = row.storage_key ?? row.file_url.split("/").at(-1) ?? "";
    const items: Item[] = [describe({ role: "main", localKey: mainKey, oldUrl: row.file_url, mime: row.mime_type ?? MIME_BY_EXT[extOf(mainKey)] ?? "" })];
    if (typeof opt.thumbKey === "string" && opt.thumbKey) items.push(describe({ role: "thumb", localKey: opt.thumbKey, oldUrl: typeof opt.thumbUrl === "string" ? opt.thumbUrl : null, mime: "image/webp" }));
    if (typeof opt.originalKey === "string" && opt.originalKey) items.push(describe({ role: "original", localKey: opt.originalKey, oldUrl: null, mime: MIME_BY_EXT[extOf(opt.originalKey)] ?? "" }));
    for (const item of items) {
      ownedFiles.add(item.localKey.startsWith("private/") ? `storage/cms-private/${item.localKey.slice(8)}` : `public/uploads/cms/${item.localKey}`);
      totals.files += 1; totals.bytes += item.size ?? 0;
      if (item.role === "original") totals.privateOriginals += 1;
      if (item.mime === "application/pdf") totals.pdfs += 1;
    }
    if (row.file_url !== `/uploads/cms/${mainKey}`) items[0].problem ??= "file_url does not match the local key";
    const refs: Record<string, unknown> = {};
    for (const item of items) if (item.oldUrl) refs[item.role] = allRefs.get(item.oldUrl) ?? {};
    const problems = items.filter((i) => i.problem).map((i) => `${i.role}: ${i.problem}`);
    const embedded = Object.values(refs).flatMap((r) => Object.values(r as Record<string, { embedded: number }>)).reduce((s, r) => s + r.embedded, 0);
    if (embedded > 0) problems.push(`${embedded} reference(s) embed the URL inside an absolute URL — rewrite refused`);
    const entry: Record<string, unknown> = {
      id: row.id, mime: row.mime_type,
      files: items.map((i) => ({ role: i.role, localKey: i.localKey, cloudinaryKey: i.cloudKey, size: i.size ?? null, sha256: i.sha256 ?? null, problem: i.problem ?? null })),
      references: refs, problems,
    };
    report.push(entry);
    if (problems.length) { totals.problems += 1; if (mode !== "dry-run") { entry.status = "skipped (problems)"; } continue; }
    if (mode === "dry-run") { entry.status = "ready"; continue; }

    // ---- upload + verify every file of this row ----
    const rowState: RowState = state.rows[row.id] ?? { assets: {} };
    state.rows[row.id] = rowState;
    try {
      for (const item of items) {
        const done = rowState.assets[item.role];
        if (done && done.sha256 === item.sha256 && done.cloudKey === item.cloudKey) continue;
        const url = await uploadAndVerify(item);
        rowState.assets[item.role] = { cloudKey: item.cloudKey, sha256: item.sha256!, url, verifiedAt: new Date().toISOString() };
        delete rowState.error;
        saveState(state);
        totals.uploaded += 1;
      }
    } catch (error) {
      rowState.error = error instanceof Error ? error.message : String(error);
      saveState(state); totals.failed += 1; entry.status = `upload failed: ${rowState.error}`; continue;
    }
    if (mode === "upload-only") { entry.status = "uploaded + verified (database unchanged)"; continue; }
    if (rowState.applied && !rowState.rolledBackAt) { entry.status = "already applied"; continue; }

    // ---- switch the row: one transaction, under the same lock the media delete route takes ----
    try {
      const main = rowState.assets.main!;
      const thumb = rowState.assets.thumb;
      const original = rowState.assets.original;
      const result = await sql.begin(async (tx) => {
        await tx`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`;
        const [current] = await tx<MediaRow[]>`select id, file_url, mime_type, storage_key, storage_provider, optimization from public.cms_media where id = ${row.id} for update`;
        if (!current || current.storage_provider !== "local" || current.file_url !== row.file_url || (current.storage_key ?? null) !== (row.storage_key ?? null)) throw new Error("media row changed since it was read; re-run");
        const oldUrls = items.flatMap((i) => (i.oldUrl ? [i.oldUrl] : []));
        const before = await findReferences(tx, columns, oldUrls);
        if ([...before.values()].some((r) => Object.values(r).some((c) => c.embedded > 0))) throw new Error("URL embedded inside an absolute URL; rewrite refused");
        const rewrites = await rewriteFound(tx, columns, before.get(row.file_url) ?? {}, row.file_url, main.url);
        const thumbItem = items.find((i) => i.role === "thumb");
        if (thumb && thumbItem?.oldUrl) Object.entries(await rewriteFound(tx, columns, before.get(thumbItem.oldUrl) ?? {}, thumbItem.oldUrl, thumb.url)).forEach(([k, v]) => { rewrites[`thumb:${k}`] = v; });
        const optimization = current.optimization ? { ...current.optimization, ...(thumb ? { thumbKey: thumb.cloudKey, thumbUrl: thumb.url } : {}), ...(original ? { originalKey: original.cloudKey } : {}) } : null;
        await tx`update public.cms_media set storage_provider = 'cloudinary', storage_key = ${main.cloudKey}, file_url = ${main.url},
          optimization = ${optimization ? tx.json(optimization as postgres.JSONValue) : null}, updated_at = now() where id = ${row.id}`;
        // Nothing may still point at the old local URLs (searched again in EVERY content column).
        const left = await findReferences(tx, columns, oldUrls);
        if ([...left.values()].some((r) => Object.keys(r).length > 0)) throw new Error("old URL still referenced after rewrite");
        return {
          old: { file_url: current.file_url, storage_key: current.storage_key, storage_provider: current.storage_provider, optimization: current.optimization },
          new: { file_url: main.url, storage_key: main.cloudKey, storage_provider: "cloudinary", optimization }, rewrites,
        };
      });
      rowState.applied = { at: new Date().toISOString(), ...result };
      delete rowState.rolledBackAt; delete rowState.error;
      saveState(state); totals.applied += 1; entry.status = "applied"; entry.rewrites = result.rewrites;
    } catch (error) {
      rowState.error = error instanceof Error ? error.message : String(error);
      saveState(state); totals.failed += 1; entry.status = `database switch failed (rolled back): ${rowState.error}`;
    }
  }

  const present = [...listFiles(path.join(source!, "public/uploads/cms")).map((f) => `public/uploads/cms/${f}`), ...listFiles(path.join(source!, "storage/cms-private")).map((f) => `storage/cms-private/${f}`)];
  const unowned = only ? [] : present.filter((f) => !ownedFiles.has(f));
  totals.queries = queryCount; totals.durationMs = Date.now() - startedAt;
  const summary = { mode, target, generatedAt: new Date().toISOString(), totals, filesInSource: present.length, unownedFiles: unowned, rows: report };
  mkdirSync(path.dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ...totals, filesInSource: present.length, unownedFiles: unowned.length }));
  console.log(`report: ${path.relative(root, reportPath)}${mode !== "dry-run" ? ` | state: ${path.relative(root, statePath)}` : ""}`);
  if (totals.failed > 0) process.exitCode = 2;
}

async function rollback(state: State) {
  const columns = await contentColumns(pool);
  let reverted = 0, failed = 0;
  for (const [id, rowState] of Object.entries(state.rows)) {
    if (only && id !== only) continue;
    if (!rowState.applied || rowState.rolledBackAt) continue;
    const { old, new: next } = rowState.applied as unknown as { old: MediaRow; new: MediaRow };
    try {
      await sql.begin(async (tx) => {
        await tx`select pg_advisory_xact_lock(hashtext('cms_media_references'), 1)`;
        const [current] = await tx<MediaRow[]>`select id, file_url, storage_key, storage_provider from public.cms_media where id = ${id} for update`;
        if (!current || current.storage_provider !== "cloudinary" || current.storage_key !== next.storage_key) throw new Error("media row changed since the migration; not reverted");
        const oldThumb = typeof old.optimization?.thumbUrl === "string" ? old.optimization.thumbUrl : null;
        const newThumb = typeof next.optimization?.thumbUrl === "string" ? next.optimization.thumbUrl : null;
        const newUrls = [next.file_url, ...(oldThumb && newThumb ? [newThumb] : [])];
        const found = await findReferences(tx, columns, newUrls);
        await rewriteFound(tx, columns, found.get(next.file_url) ?? {}, next.file_url, old.file_url);
        if (oldThumb && newThumb) await rewriteFound(tx, columns, found.get(newThumb) ?? {}, newThumb, oldThumb);
        const left = await findReferences(tx, columns, newUrls);
        if ([...left.values()].some((r) => Object.keys(r).length > 0)) throw new Error("Cloudinary URL still referenced after rollback rewrite");
        await tx`update public.cms_media set storage_provider = ${old.storage_provider}, storage_key = ${old.storage_key}, file_url = ${old.file_url},
          optimization = ${old.optimization ? tx.json(old.optimization as postgres.JSONValue) : null}, updated_at = now() where id = ${id}`;
      });
      rowState.rolledBackAt = new Date().toISOString(); saveState(state); reverted += 1;
    } catch (error) {
      rowState.error = error instanceof Error ? error.message : String(error); saveState(state); failed += 1;
    }
  }
  console.log(JSON.stringify({ reverted, failed, queries: queryCount, durationMs: Date.now() - startedAt, note: "Cloudinary copies were kept; local files were never touched" }));
  if (failed) process.exitCode = 2;
}

try { await main(); } finally { await sql.end({ timeout: 5 }); }
