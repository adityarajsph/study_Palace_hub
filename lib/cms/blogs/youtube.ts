/**
 * YouTube Video Embed component of the Blog article: URL parsing and the saved settings. Pure functions shared by
 * the server validation, the Page Builder and the public renderer, so every surface reads a URL the same way.
 * Accepted hosts: youtube.com (watch, shorts, embed, live, v), youtu.be and youtube-nocookie.com, over HTTPS only.
 */

/** Resource limit: videos per component. Generous, but bounded so one component cannot grow the article without limit. */
export const MAX_VIDEOS_PER_BLOCK = 50;

export const VIDEO_ASPECTS = [
  { value: "16:9", label: "16:9 (standard video)", ratio: 16 / 9 },
  { value: "4:3", label: "4:3 (classic)", ratio: 4 / 3 },
  { value: "1:1", label: "1:1 (square)", ratio: 1 },
  { value: "9:16", label: "9:16 (vertical, Shorts)", ratio: 9 / 16 },
] as const;
export const VIDEO_ALIGNMENTS = [
  { value: "left", label: "Left" }, { value: "center", label: "Centred" }, { value: "right", label: "Right" },
] as const;

/** Player width in the article: maximum widths (Full width = the article column). Medium is the default. */
export const VIDEO_SIZES = [
  { value: "small", label: "Small (max 420 px)" }, { value: "medium", label: "Medium (max 640 px, default)" },
  { value: "large", label: "Large (max 800 px)" }, { value: "full", label: "Full width (article width)" },
] as const;

export type VideoItem = { url: string; title: string; description: string };
export type VideoOptions = { aspect: string; align: "left" | "center" | "right"; size: string; autoplay: boolean; mute: boolean; loop: boolean; controls: boolean; fullscreen: boolean };

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com", "youtube-nocookie.com"]);
const ID = /^[A-Za-z0-9_-]{11}$/;

/** The 11-character video ID of a YouTube URL, or null when the URL is not a valid YouTube video link. */
export function parseYouTubeId(value: string): string | null {
  const raw = value.trim();
  if (!raw || raw.length > 300) return null;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || !YOUTUBE_HOSTS.has(url.hostname)) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  if (url.hostname === "youtu.be") id = segments[0] ?? null;
  else if (url.pathname === "/watch" || url.pathname === "/watch/") id = url.searchParams.get("v");
  else if (["shorts", "embed", "live", "v"].includes(segments[0] ?? "") && segments.length === 2) id = segments[1];
  return id && ID.test(id) ? id : null;
}

/** Canonical watch URL for a parsed ID (what the editor stores after a valid paste is recognised). */
export const watchUrlFor = (id: string) => `https://www.youtube.com/watch?v=${id}`;

const str = (value: unknown) => typeof value === "string" ? value : "";

/** Saved videos of a component; the earlier single `videoUrl` is read as the first video. */
export function videosOf(content: Record<string, unknown>): VideoItem[] {
  const list = Array.isArray(content.videos) ? content.videos : [];
  const items = list.map((item) => { const entry = (item ?? {}) as Record<string, unknown>; return { url: str(entry.url).trim(), title: str(entry.title), description: str(entry.description) }; });
  if (!Array.isArray(content.videos) && str(content.videoUrl).trim()) items.push({ url: str(content.videoUrl).trim(), title: "", description: "" });
  return items.slice(0, MAX_VIDEOS_PER_BLOCK);
}

export function videoOptionsOf(content: Record<string, unknown>): VideoOptions {
  const aspect = VIDEO_ASPECTS.some((item) => item.value === content.aspect) ? String(content.aspect) : "16:9";
  const align = content.align === "left" || content.align === "right" ? content.align : "center";
  const autoplay = content.autoplay === true;
  const size = VIDEO_SIZES.some((item) => item.value === content.videoSize) ? String(content.videoSize) : "medium";
  return { aspect, align, size, autoplay, mute: autoplay || content.mute === true, loop: content.loop === true, controls: content.controls !== false, fullscreen: content.fullscreen !== false };
}

/** Privacy-enhanced embed URL with the chosen player options. Built only from a validated ID. */
export function embedSrc(id: string, options: VideoOptions, start: { autoplay?: boolean; muted?: boolean } = {}): string {
  const params = new URLSearchParams({
    rel: "0", modestbranding: "1", playsinline: "1", enablejsapi: "1",
    autoplay: (start.autoplay ?? options.autoplay) ? "1" : "0",
    mute: (start.muted ?? options.mute) ? "1" : "0",
    // Partial options objects (e.g. the gallery album renderer) still get YouTube's controls and
    // fullscreen button: omitting the flag must mean the default, not "hidden".
    controls: options.controls !== false ? "1" : "0",
    fs: options.fullscreen !== false ? "1" : "0",
  });
  if (options.loop) { params.set("loop", "1"); params.set("playlist", id); }
  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
}
