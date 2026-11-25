/**
 * YouTube links entered in the CMS (pure; client- and server-safe).
 *
 * Accepted (https only, no credentials or ports):
 *   https://www.youtube.com/watch?v=ID      https://youtu.be/ID
 *   https://www.youtube.com/embed/ID        https://www.youtube.com/shorts/ID
 *   https://www.youtube.com/live/ID         https://www.youtube-nocookie.com/embed/ID (privacy-enhanced)
 * plus a bare 11-character video ID (the Freshers party videos were originally stored as IDs).
 * Anything else, including iframe HTML and other hosts, is rejected. Links are converted to an
 * embed URL; a privacy-enhanced (nocookie) link stays privacy-enhanced.
 */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

export type YouTubeVideo = { id: string; privacy: boolean };

export function parseYouTube(value: unknown): YouTubeVideo | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (VIDEO_ID.test(text)) return { id: text, privacy: false };
  if (text.length > 1_000 || /[\s<>"'\\]/.test(text)) return null;
  let url: URL;
  try { url = new URL(text); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (!HOSTS.has(host)) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  if (host.endsWith("youtu.be")) id = parts.length === 1 ? parts[0] : null;
  else if (parts.length === 1 && parts[0] === "watch") id = url.searchParams.get("v");
  else if (parts.length === 2 && ["embed", "shorts", "live", "v"].includes(parts[0])) id = parts[1];
  return id && VIDEO_ID.test(id) ? { id, privacy: host.includes("nocookie") } : null;
}

/** "" (no video) or a supported YouTube link / video ID. */
export const isYouTubeLink = (value: string): boolean => value.trim() === "" || parseYouTube(value) !== null;

/**
 * Embed URL for an iframe, or null when the value is empty or not a supported YouTube link.
 * `query` is appended as-is (the components keep their original player parameters).
 */
export function youTubeEmbedUrl(value: unknown, query = ""): string | null {
  const video = parseYouTube(value);
  if (!video) return null;
  return `https://www.${video.privacy ? "youtube-nocookie" : "youtube"}.com/embed/${video.id}${query ? `?${query}` : ""}`;
}

/** Public watch page for a video (used by the editor's "Open on YouTube" link). */
export function youTubeWatchUrl(value: unknown): string | null {
  const video = parseYouTube(value);
  return video ? `https://www.youtube.com/watch?v=${video.id}` : null;
}
