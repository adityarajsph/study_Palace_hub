"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import { Image } from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { TextAlign } from "@tiptap/extension-text-align";
import { Youtube } from "@tiptap/extension-youtube";
import { useEditor, EditorContent, type JSONContent } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import NextImage from "next/image";

type MediaItem = { id: string; fileName: string; fileUrl: string; altText: string; caption: string | null };
const emptyDocument: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };
const actionClass = "rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";

export default function RichContentEditor({ value, onChange }: { value: JSONContent | null; onChange: (next: JSONContent) => void }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [mediaError, setMediaError] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const initial = useMemo(() => value ?? emptyDocument, [value]);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
      TextStyle, Color.configure({ types: ["textStyle"] }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Image.configure({ allowBase64: false }),
      TableKit.configure({ table: { resizable: false } }),
      Youtube.configure({ controls: true, nocookie: true, width: 640, height: 360 }),
    ],
    content: initial,
    onUpdate: ({ editor: current }) => onChange(current.getJSON()),
    editorProps: { attributes: { class: "prose prose-slate max-w-none min-h-72 p-4 outline-none focus:outline-none" } },
  });
  useEffect(() => {
    if (!editor) return;
    const next = JSON.stringify(value ?? emptyDocument);
    if (next !== JSON.stringify(editor.getJSON())) editor.commands.setContent(value ?? emptyDocument, { emitUpdate: false });
  }, [editor, value]);

  const loadMedia = useCallback(async () => {
    setMediaError("");
    try {
      const response = await fetch("/api/admin/media?type=images&pageSize=60", { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to load media");
      setMedia(payload?.data ?? []);
    } catch (error) { setMediaError(error instanceof Error ? error.message : "Unable to load media"); }
  }, []);
  function insertImage(url: string, alt = "") {
    if (!editor || !url.trim()) return;
    editor.chain().focus().setImage({ src: url.trim(), alt }).run();
    setImageUrl(""); setPickerOpen(false);
  }
  function addLink() {
    if (!editor) return;
    const url = window.prompt("Enter an HTTPS URL or site path");
    if (!url) return;
    if (!(url.startsWith("/") && !url.startsWith("//")) && !/^https:\/\//i.test(url)) { setMediaError("Links must use HTTPS or a site path."); return; }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url, target: "_blank", rel: "noopener noreferrer nofollow" }).run();
  }
  function addYoutube() {
    if (!editor) return;
    const src = window.prompt("Paste a YouTube video URL");
    if (!src) return;
    if (!/^https:\/\/(?:www\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(src)) { setMediaError("Use a YouTube HTTPS URL."); return; }
    editor.commands.setYoutubeVideo({ src });
  }

  if (!editor) return <div className="min-h-72 animate-pulse rounded-xl bg-slate-100" aria-label="Loading rich text editor" />;
  return <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
    <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 p-2" aria-label="Rich text toolbar">
      <select aria-label="Text style" className={actionClass} value={editor.isActive("heading") ? `h${editor.getAttributes("heading").level}` : "p"} onChange={(event) => event.target.value === "p" ? editor.chain().focus().setParagraph().run() : editor.chain().focus().toggleHeading({ level: Number(event.target.value.slice(1)) as 1 | 2 | 3 | 4 | 5 | 6 }).run()}>
        <option value="p">Paragraph</option>{[1,2,3,4,5,6].map((level)=><option key={level} value={`h${level}`}>Heading {level}</option>)}
      </select>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().toggleBold().run()} aria-pressed={editor.isActive("bold")}>Bold</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().toggleItalic().run()} aria-pressed={editor.isActive("italic")}>Italic</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().toggleUnderline().run()} aria-pressed={editor.isActive("underline")}>Underline</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().toggleStrike().run()} aria-pressed={editor.isActive("strike")}>Strike</button>
      <input aria-label="Text color" type="color" defaultValue="#334155" className="h-8 w-10 rounded border border-slate-200 bg-white p-1" onChange={(event)=>editor.chain().focus().setColor(event.target.value).run()}/>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().setTextAlign("left").run()}>Left</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().setTextAlign("center").run()}>Center</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().setTextAlign("right").run()}>Right</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().toggleBulletList().run()}>Bullets</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().toggleOrderedList().run()}>Numbered</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().toggleBlockquote().run()}>Quote</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().setHorizontalRule().run()}>Separator</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>Table</button>
      <button type="button" className={actionClass} onClick={addLink}>Link</button>
      <button type="button" className={actionClass} onClick={()=>{setPickerOpen(true);void loadMedia();}}>Image</button>
      <button type="button" className={actionClass} onClick={addYoutube}>YouTube</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().undo().run()}>Undo</button>
      <button type="button" className={actionClass} onClick={()=>editor.chain().focus().redo().run()}>Redo</button>
    </div>
    {mediaError&&<p role="alert" className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-sm text-rose-700">{mediaError}</p>}
    <EditorContent editor={editor}/>
    {pickerOpen&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3" role="dialog" aria-modal="true" aria-label="Choose image from media library">
      <div className="max-h-[85vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6">
        <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-bold">Choose an image</h2><button type="button" className={actionClass} onClick={()=>setPickerOpen(false)}>Close</button></div>
        <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={(event)=>{event.preventDefault();insertImage(imageUrl);}}><input className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" type="url" value={imageUrl} onChange={(event)=>setImageUrl(event.target.value)} placeholder="Or paste an approved image URL"/><button className={actionClass}>Insert URL</button></form>
        {mediaError&&<p role="alert" className="mt-3 text-sm text-rose-700">{mediaError}</p>}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">{media.map((item)=><button key={item.id} type="button" onClick={()=>insertImage(item.fileUrl,item.altText)} className="overflow-hidden rounded-xl border border-slate-200 text-left hover:border-emerald-500"><NextImage src={item.fileUrl} alt={item.altText} width={360} height={240} unoptimized className="h-28 w-full object-cover"/><span className="block truncate px-2 py-1 text-xs">{item.fileName}</span></button>)}</div>
        {!media.length&&!mediaError&&<p className="py-8 text-center text-sm text-slate-500">No images yet. Upload one in the Media Library.</p>}
      </div>
    </div>}
  </div>;
}
