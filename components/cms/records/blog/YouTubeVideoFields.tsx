"use client";

/**
 * Settings of the YouTube Video Embed component (right panel): one or more YouTube links, each with an optional title
 * and description, and the player options shared by the component. The link is recognised as the administrator
 * types (watch, youtu.be, Shorts, embed and live links); the server validates it again on save.
 */
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { MAX_VIDEOS_PER_BLOCK, VIDEO_ALIGNMENTS, VIDEO_ASPECTS, VIDEO_SIZES, parseYouTubeId, videoOptionsOf, videosOf, type VideoItem } from "@/lib/cms/blogs/youtube";

const input = "mt-1.5 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
const small = "grid size-7 place-items-center rounded-md border border-slate-200 bg-white text-slate-600 hover:border-emerald-400 disabled:opacity-40";
const EMPTY: VideoItem = { url: "", title: "", description: "" };
const TOGGLES: Array<{ key: "autoplay" | "mute" | "loop" | "controls" | "fullscreen"; label: string; hint?: string }> = [
  { key: "autoplay", label: "Autoplay", hint: "Starts muted while the video is on screen; pauses when it scrolls away" },
  { key: "mute", label: "Muted" },
  { key: "loop", label: "Loop" },
  { key: "controls", label: "Player controls" },
  { key: "fullscreen", label: "Fullscreen button" },
];

export default function YouTubeVideoFields({ content, onContent, errors, errorBase }: { content: Record<string, unknown>; onContent: (key: string, value: unknown) => void; errors: Record<string, string>; errorBase: string }) {
  const videos = videosOf(content);
  const options = videoOptionsOf(content);
  const set = (next: VideoItem[]) => onContent("videos", next);
  const patch = (index: number, change: Partial<VideoItem>) => set(videos.map((entry, i) => i === index ? { ...entry, ...change } : entry));
  const move = (index: number, delta: number) => { const target = index + delta; if (target < 0 || target >= videos.length) return; const next = [...videos]; [next[index], next[target]] = [next[target], next[index]]; set(next); };

  return <div className="space-y-5" data-youtube-fields>
    <div className="space-y-3">
      <div className="flex items-center justify-between"><p className="text-xs font-bold text-slate-800">Videos</p><span className="text-[11px] text-slate-500">{videos.length} of {MAX_VIDEOS_PER_BLOCK}</span></div>
      {videos.map((item, index) => {
        const id = parseYouTubeId(item.url);
        const error = errors[`${errorBase}.content.videos.${index}.url`] ?? (index === 0 ? errors[`${errorBase}.content.videoUrl`] : undefined);
        const status = id ? `Video ID ${id} recognised` : item.url.trim() ? "Not a valid YouTube link" : "Paste a YouTube watch, youtu.be, Shorts, embed or live link";
        return <div key={index} data-video-slot={index} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-800">Video {index + 1}</p>
            <div className="flex items-center gap-1">
              <button type="button" aria-label={`Move video ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)} className={small}><ArrowUp size={13} /></button>
              <button type="button" aria-label={`Move video ${index + 1} down`} disabled={index === videos.length - 1} onClick={() => move(index, 1)} className={small}><ArrowDown size={13} /></button>
              <button type="button" onClick={() => set(videos.filter((_, i) => i !== index))} className="ml-1 inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700"><Trash2 size={12} />Remove video</button>
            </div>
          </div>
          <label className="block text-xs font-semibold text-slate-700">YouTube URL
            <input aria-label={`Video ${index + 1} YouTube URL`} value={item.url} onChange={(event) => patch(index, { url: event.target.value })} placeholder="https://www.youtube.com/watch?v=…" className={input} />
          </label>
          <p role={id || !item.url.trim() ? "status" : "alert"} className={`text-[11px] ${id ? "text-emerald-800" : item.url.trim() ? "text-rose-700" : "text-slate-500"}`}>{status}</p>
          {error && <p role="alert" className="text-[11px] text-rose-700">{error}</p>}
          <label className="block text-xs font-semibold text-slate-700">Title (optional)
            <input aria-label={`Video ${index + 1} title`} value={item.title} maxLength={200} onChange={(event) => patch(index, { title: event.target.value })} className={input} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Description (optional)
            <textarea aria-label={`Video ${index + 1} description`} value={item.description} maxLength={1000} rows={3} onChange={(event) => patch(index, { description: event.target.value })} className={`${input} resize-y`} />
          </label>
        </div>;
      })}
      <button type="button" disabled={videos.length >= MAX_VIDEOS_PER_BLOCK} onClick={() => set([...videos, { ...EMPTY }])} className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-emerald-300 py-2 text-xs font-semibold text-emerald-800 disabled:opacity-40"><Plus size={14} />Add another video</button>
      {errors[`${errorBase}.content.videos`] && <p role="alert" className="text-[11px] text-rose-700">{errors[`${errorBase}.content.videos`]}</p>}
    </div>

    <div className="grid grid-cols-2 gap-3">
      <label className="block text-xs font-semibold text-slate-700">Aspect ratio
        <select aria-label="Video aspect ratio" value={options.aspect} onChange={(event) => onContent("aspect", event.target.value)} className={input}>
          {VIDEO_ASPECTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label className="block text-xs font-semibold text-slate-700">Video alignment
        <select aria-label="Video alignment" value={options.align} onChange={(event) => onContent("align", event.target.value)} className={input}>
          {VIDEO_ALIGNMENTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label className="block text-xs font-semibold text-slate-700">Video size
        <select aria-label="Video size" value={options.size} onChange={(event) => onContent("videoSize", event.target.value)} className={input}>
          {VIDEO_SIZES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
    </div>
    <div className="space-y-2">
      {TOGGLES.map((toggle) => {
        // Autoplay implies muted (browsers allow muted autoplay only), so Muted is shown on and locked while Autoplay is on.
        const checked = toggle.key === "mute" ? options.mute : options[toggle.key];
        return <label key={toggle.key} className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700">
          <span>{toggle.label}{toggle.hint && <span className="mt-0.5 block font-normal text-slate-500">{toggle.hint}</span>}</span>
          <input aria-label={`Video ${toggle.label.toLowerCase()}`} type="checkbox" checked={checked} disabled={toggle.key === "mute" && options.autoplay} onChange={(event) => onContent(toggle.key, event.target.checked)} className="mt-0.5 size-4 accent-emerald-700" />
        </label>;
      })}
    </div>
    <p className="text-[11px] leading-4 text-slate-500">Paste a YouTube link; the video is embedded without leaving the site and plays only when a visitor presses play (unless Autoplay is on).</p>
  </div>;
}
