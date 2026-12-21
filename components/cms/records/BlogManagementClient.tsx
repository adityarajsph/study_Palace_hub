"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import BlogPostDesigner from "@/components/cms/records/BlogPostDesigner";
import { approvedBodyBlocks } from "@/lib/cms/blogs/approved-template";
import { BLOCK_LABELS } from "@/lib/cms/blogs/blocks";
import { flatten, type TreeBlock } from "@/lib/cms/blogs/block-tree";
import { isValidPublicationDate } from "@/lib/cms/blogs/dates";
import BlogDashboard from "@/components/cms/records/blog/BlogDashboard";
import { useAdminFeedback } from "@/components/cms/AdminFeedbackProvider";
import type { BlogPostMeta } from "@/components/cms/records/blog/BlogPublishPanel";
import type { BlogArticle } from "@/lib/cms/blogs/public";

type Stored = { id: string; title: string; slug: string; updatedAt?: string; status: string; draftVersion: number; publishedVersion: number | null; draft: BlogArticle; published: BlogArticle | null; versions?: Array<{ id: string; version: number; createdAt: string; snapshot: BlogArticle }> };
type Issue = { path?: Array<string | number>; message?: string };
type MessageType = "success" | "error" | "info";
/** A new article: the approved Blog design is loaded as its fixed default components (fresh IDs, no factual content). */
/**
 * Article without components. This is the only article rendered on the server and in the first client render, so
 * server HTML and client hydration agree. Components with random IDs are never created during render.
 */
const emptyShell = (): BlogArticle => ({ title: "", slug: "", subtitle: "", category: "", author: "", authorImage: "", publishDate: "", readTime: 0, tags: [], featuredImage: "", featuredImageAlt: "", featuredImageCaption: "", seo: { title: "", description: "" }, components: [] });
/** A new article with the default components (fresh UUIDs). Called after mount only, on a user's "new article". */
const emptyArticle = (): BlogArticle => ({ ...emptyShell(), components: approvedBodyBlocks(false) as BlogArticle["components"] });

function normalizeArticle(value: BlogArticle): BlogArticle {
  return { ...emptyShell(), ...value, authorImage: value.authorImage ?? "", publishDate: value.publishDate ?? "", readTime: Number.isFinite(value.readTime) ? value.readTime : 0, tags: Array.isArray(value.tags) ? value.tags : [], featuredImageAlt: value.featuredImageAlt ?? "", featuredImageCaption: value.featuredImageCaption ?? "", seo: { title: "", description: "", ...(value.seo ?? {}) }, components: Array.isArray(value.components) ? value.components : [] };
}

class RequestError extends Error { constructor(message: string, readonly issues: Issue[] = [], readonly status = 0) { super(message); } }
async function json<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(payload?.error?.message || `Request failed (${response.status})`, Array.isArray(payload?.error?.issues) ? payload.error.issues : [], response.status);
  return payload.data as T;
}
const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120);
/** Error key → the control that fixes it (title is in the toolbar; the rest live in Page Settings). */
const FOCUS_TARGET: Record<string, { label: string; settings: boolean }> = { title: { label: "Article title", settings: false }, slug: { label: "URL slug", settings: true }, category: { label: "Category", settings: true }, author: { label: "Author", settings: true } };
function issueMap(issues: Issue[]) {
  return Object.fromEntries(issues.filter((issue) => issue.path?.length && issue.message).map((issue) => [issue.path!.join("."), issue.message!])) as Record<string, string>;
}

export default function BlogManagementClient({ mode, postId, initialStatus = "all" }: { mode: "list" | "editor"; postId?: string; initialStatus?: string }) {
  const router = useRouter();
  const { notify, confirm } = useAdminFeedback();
  const [post, setPost] = useState<Stored | null>(null);
  /** The starting article of this editor session: the baseline for "unsaved changes" on a new post. */
  const [seed, setSeed] = useState<BlogArticle>(emptyShell);
  const [draft, setDraft] = useState<BlogArticle>(emptyShell);
  /** False until the article is known: a new article after mount, an existing article after its record loads. */
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<MessageType>("info");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<BlogArticle[]>([]);
  const [redo, setRedo] = useState<BlogArticle[]>([]);
  const [savedSnapshot, setSavedSnapshot] = useState("");
  /** Guards against duplicate records from repeated Save / Publish clicks while a request is running. */
  const inflight = useRef(false);
  const article = post?.draft ?? draft;
  const dirty = JSON.stringify(article) !== (savedSnapshot || JSON.stringify(seed));
  /** The article as it is on screen now, read by responses that arrive after the author kept typing. */
  const latestArticle = useRef<BlogArticle>(emptyShell());
  /** The record ID in the URL. A response for a record the author has navigated away from is not applied. */
  const routeRef = useRef(postId);
  /** Sequence of record loads: only the newest load may update the editor. */
  const loadSeq = useRef(0);
  useEffect(() => { latestArticle.current = article; });
  useEffect(() => { routeRef.current = postId; }, [postId]);

  /**
   * Loads a record into the editor, by default the record in the URL. `since` is the article when the request began:
   * if the author has typed since, that text is kept and only the stored version/status refresh. A superseded load is ignored.
   */
  async function loadPost(id: string | undefined = post?.id ?? postId, since?: string) {
    const seq = ++loadSeq.current;
    try {
      const data = await json<Stored>(await fetch(`/api/admin/blogs/${id}`, { cache: "no-store" }));
      if (seq !== loadSeq.current) return;
      const serverDraft = normalizeArticle(data.draft);
      const published = data.published ? normalizeArticle(data.published) : null;
      const kept = since !== undefined && JSON.stringify(latestArticle.current) !== since ? latestArticle.current : serverDraft;
      setPost({ ...data, draft: kept, published }); setDraft(kept); setSavedSnapshot(JSON.stringify(serverDraft));
      if (since === undefined) { setHistory([]); setRedo([]); }
      setReady(true);
    }
    catch (error) { if (seq === loadSeq.current) showError(error, "Could not load article"); }
  }
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (mode !== "editor") return;
      // The first save switches the URL with history.replaceState, so that history entry still holds the "new" page.
      // Returning to it (browser Back) renders this page as "new" under the saved record's URL: load that record,
      // otherwise a blank article is shown and Save Draft creates a duplicate.
      const urlId = postId === "new" ? window.location.pathname.match(/^\/admin\/dashboard\/blogs\/([0-9a-f-]{36})\/?$/i)?.[1] : undefined;
      const recordId = postId && postId !== "new" ? postId : urlId;
      if (recordId) {
        // Another record on this page (for example the copy created by Duplicate): drop the previous record so its
        // content is never shown or saved under the new URL, then load the record named by the URL.
        setPost(null); setReady(false); setSavedSnapshot(""); setHistory([]); setRedo([]);
        void loadPost(recordId);
        return;
      }
      loadSeq.current++;
      // New article: its default components are created here, after mount, so they never appear in server HTML.
      const fresh = emptyArticle();
      setSeed(fresh); setDraft(fresh); setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  // Load only when route identity changes; editing is locally controlled.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, postId]);
  function showError(error: unknown, fallback: string) {
    const cause = error instanceof RequestError ? error : null;
    const nextErrors = issueMap(cause?.issues ?? []);
    const issueLabel = (path: Array<string | number> = []) => {
      const parts = path.map(String);
      const fieldLabels: Record<string, string> = { title: "Article title", slug: "URL slug", subtitle: "Subtitle", publishDate: "Publication date", author: "Author", authorId: "Author profile", category: "Category", categoryId: "Category profile", featuredImage: "Featured image", image: "Image", imageAlt: "Alternative text", heading: "Heading", text: "Text", url: "URL", href: "Link", buttonUrl: "Button URL", caption: "Caption", answer: "Answer", question: "Question", ogImage: "Social sharing image" };
      if (parts[0] === "components") {
        const parent = article.components[Number(parts[1])] as TreeBlock | undefined;
        let block = parent;
        let childIndex: number | null = null;
        for (let index = 2; block && index < parts.length - 1; index++) if (parts[index] === "children") { childIndex = Number(parts[index + 1]); block = block.children?.[childIndex]; }
        const flat = flatten(article.components as unknown as TreeBlock[]);
        const positionBlock = childIndex !== null ? parent : block;
        const position = Math.max(1, 5 + flat.findIndex((item) => item.block.id === positionBlock?.id));
        const fieldAt = parts.lastIndexOf("content") + 1;
        const fieldPath = parts.slice(fieldAt > 0 ? fieldAt : Math.max(2, parts.length - 1));
        const itemIndex = fieldPath.find((segment) => /^\d+$/.test(segment));
        const key = parts.at(-1) ?? "";
        const field = key === "image" ? "Image URL" : fieldLabels[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (value) => value.toUpperCase());
        const component = BLOCK_LABELS[positionBlock?.type ?? ""] ?? "Blog component";
        const nested = childIndex !== null ? ` → Child ${childIndex + 1} (${BLOCK_LABELS[block?.type ?? ""] ?? "Component"})` : "";
        return `Position ${position} → ${component}${nested}${itemIndex ? ` → Item ${Number(itemIndex) + 1}` : ""} → ${field}`;
      }
      return fieldLabels[parts[0] ?? ""] ?? (parts.at(-1) ?? "Field").replace(/([A-Z])/g, " $1").replace(/^./, (value) => value.toUpperCase());
    };
    const issueDetails = (cause?.issues ?? []).slice(0, 2).map((issue) => `${issueLabel(issue.path)} — ${issue.message ?? "Invalid value"}`).join("; ");
    setErrors(nextErrors);
    const detail = cause?.status === 401 ? "Your admin session has expired. Sign in again and retry."
      : cause?.status === 403 ? "You do not have permission to perform this action."
        : cause?.status === 409 ? (cause.message.toLowerCase().includes("slug") ? "This URL slug is already in use. Choose another slug." : cause.message)
          : error instanceof TypeError ? "Unable to connect to the server. Please try again."
            : cause?.issues.length ? `${Object.keys(nextErrors).length} field${Object.keys(nextErrors).length === 1 ? " needs" : "s need"} correction. ${issueDetails}`
              : cause && cause.status >= 500 ? "Unable to save changes. Please try again."
                : cause?.message ?? (error instanceof Error ? error.message : fallback);
    setMessage(detail); setMessageType("error");
    notify("error", detail);
    const first = cause?.issues?.find((issue) => issue.path?.length)?.path?.at(-1);
    if (first) window.setTimeout(() => document.querySelector<HTMLElement>(`[aria-label="${CSS.escape(String(first))}"]`)?.focus(), 0);
  }
  /** Sets the editor content in both states, so a save response that updates `post` never leaves stale text behind. */
  function setArticleState(next: BlogArticle) { setDraft(next); setPost((current) => (current ? { ...current, draft: next } : current)); }
  function updateArticle(next: BlogArticle) {
    setHistory((items) => [...items.slice(-39), article]); setRedo([]); setErrors({});
    setArticleState(next);
  }
  function undo() { const previous = history.at(-1); if (!previous) return; setRedo((items) => [...items, article]); setHistory((items) => items.slice(0, -1)); setArticleState(previous); }
  function redoChange() { const next = redo.at(-1); if (!next) return; setHistory((items) => [...items, article]); setRedo((items) => items.slice(0, -1)); setArticleState(next); }
  function validateArticle(action: "draft" | "publish") {
    const next: Record<string, string> = {};
    if (!article.title.trim()) next.title = "Enter an article title.";
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug || slugify(article.title))) next.slug = "Use lowercase letters, numbers and hyphens.";
    if (!isValidPublicationDate(article.publishDate)) next.publishDate = "Choose a valid publication date (or leave it empty for the date of publication).";
    if (action === "publish") {
      if (!article.category.trim()) next.category = "Choose a category before publishing.";
      if (!article.author.trim()) next.author = "Enter the author name before publishing.";
    }
    setErrors(next);
    if (Object.keys(next).length) {
      const summary = `${Object.keys(next).length} field${Object.keys(next).length === 1 ? " needs" : "s need"} correction. ${Object.entries(next).slice(0, 2).map(([key, value]) => `${FOCUS_TARGET[key]?.label ?? key}: ${value}`).join("; ")}`;
      setMessage(`${action === "draft" ? "Unable to save Blog draft." : "Unable to publish Blog."} ${summary}`); setMessageType("error");
      notify("error", `${action === "draft" ? "Unable to save Blog draft." : "Unable to publish Blog."} ${summary}`);
      const target = FOCUS_TARGET[Object.keys(next)[0]];
      if (target?.settings) window.dispatchEvent(new CustomEvent("blog-designer:open-settings"));
      if (target) window.setTimeout(() => document.querySelector<HTMLElement>(`[aria-label="${CSS.escape(target.label)}"]`)?.focus(), 80);
      return false;
    }
    return true;
  }
  /**
   * Saves the working article: the first save creates the independent Blog record (it then appears in All Blog
   * Posts and Drafts) and later saves update that same record. The URL is switched to the record without
   * remounting, so selection and undo history survive. Returns the stored record, or null when nothing was saved.
   */
  async function persist(): Promise<Stored | null> {
    if (!validateArticle("draft") || inflight.current) return null;
    inflight.current = true; setBusy(true); setMessage(""); setErrors({});
    const route = routeRef.current;
    const sent = article;
    const sentJson = JSON.stringify(sent);
    const payload = { ...sent, slug: sent.slug || slugify(sent.title) };
    try {
      const data = post
        ? await json<Stored>(await fetch(`/api/admin/blogs/${post.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ article: payload, expectedVersion: post.draftVersion }) }))
        : await json<Stored>(await fetch("/api/admin/blogs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }));
      // The author may have navigated to another article while this saved; that record must not be shown here.
      if (routeRef.current !== route) return null;
      // Typing made while the request ran is newer than the saved revision: keep it (and it stays unsaved). The stored
      // version and the saved baseline still come from the server, so dirty tracking stays accurate.
      const serverDraft = normalizeArticle(data.draft);
      const typedSince = JSON.stringify(latestArticle.current) !== sentJson ? latestArticle.current : null;
      const saved = { ...data, draft: typedSince ?? serverDraft, published: data.published ? normalizeArticle(data.published) : null };
      setPost(saved); setDraft(saved.draft); setSavedSnapshot(JSON.stringify(serverDraft)); setMessage("Draft saved"); setMessageType("success");
      notify("success", "Blog draft saved successfully.");
      if (!post) window.history.replaceState(null, "", `/admin/dashboard/blogs/${data.id}`);
      return saved;
    } catch (error) { showError(error, post ? "Save failed" : "Create failed"); return null; }
    finally { inflight.current = false; setBusy(false); }
  }
  async function save() { await persist(); }
  async function action(name: "publish" | "unpublish" | "archive" | "duplicate") {
    if (name === "publish" && !validateArticle("publish")) return;
    const route = routeRef.current;
    // Publishing publishes exactly what is on screen, and Duplicate copies the saved draft: unsaved edits are saved
    // first (a new revision), then the action runs.
    let current = post;
    if ((name === "publish" || name === "duplicate") && (!current || dirty)) { current = await persist(); if (!current) return; }
    if (!current || inflight.current || routeRef.current !== route) return;
    inflight.current = true; setBusy(true); setMessage(""); setErrors({});
    const since = JSON.stringify(latestArticle.current);
    try {
      const data = await json<Stored>(await fetch(`/api/admin/blogs/${current.id}/${name}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: name === "publish" ? JSON.stringify({ expectedVersion: current.draftVersion }) : "{}" }));
      if (name === "duplicate") { router.push(`/admin/dashboard/blogs/${data.id}`); return; }
      if (routeRef.current !== route) return;
      await loadPost(data.id, since);
      const text = name === "publish" ? "Blog published successfully." : name === "unpublish" ? "Blog unpublished successfully." : "Blog archived successfully.";
      setMessage(text); setMessageType("success"); notify("success", text);
    } catch (error) { showError(error, `${name} failed`); }
    finally { inflight.current = false; setBusy(false); }
  }
  async function deleteDraft() {
    if (!post || !await confirm({ title: "Delete Blog draft?", message: "Delete this unpublished Blog draft permanently? This action cannot be undone.", confirmLabel: "Delete draft", danger: true })) return;
    setBusy(true);
    try { await json(await fetch(`/api/admin/blogs/${post.id}`, { method: "DELETE" })); notify("success", "Blog draft permanently deleted."); router.push("/admin/dashboard/blogs"); }
    catch (error) { showError(error, "Delete failed"); }
    finally { setBusy(false); }
  }

  if (mode === "list") return <BlogDashboard initialStatus={initialStatus} />;
  // The designer never receives a placeholder article: it mounts once the real article (or the new one) is known.
  if (!ready) return <div className="grid min-h-[60dvh] place-items-center p-6 text-sm text-slate-500" role="status" aria-live="polite">{message && messageType === "error" ? <p className="text-rose-700">{message}</p> : "Loading article…"}</div>;

  // onReload: workflow actions allowed with unsaved edits (assign, cancel schedule) refresh status/version only;
  // passing the saved baseline as `since` keeps any unsaved or newly typed text instead of replacing it.
  return <BlogPostDesigner article={article} post={post} isNew={!post} busy={busy} dirty={dirty} message={message} messageType={messageType} errors={errors} onChange={updateArticle} onUndo={undo} onRedo={redoChange} canUndo={history.length > 0} canRedo={redo.length > 0} onSave={() => void save()} onPublish={() => void action("publish")} onUnpublish={() => void action("unpublish")} onDuplicate={() => void action("duplicate")} onArchive={() => void action("archive")} onDelete={() => void deleteDraft()} onRestoreVersion={updateArticle} postMeta={post as unknown as BlogPostMeta | null} onReload={() => loadPost(undefined, savedSnapshot)}/>;
}
