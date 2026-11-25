import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable fields of components/homepage/FreshersPartyHighlights.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "eyebrow", label: "Small heading above the title", kind: "text" },
  { key: "title", label: "Section title", kind: "text" },
  {
    key: "row1Images",
    label: "Photo strip — top row (scrolls left)",
    kind: "rows",
    itemLabel: "Photo",
    fields: [{ key: "image", label: "Photo", kind: "image" }],
  },
  {
    key: "row2Images",
    label: "Photo strip — bottom row (scrolls right)",
    kind: "rows",
    itemLabel: "Photo",
    fields: [{ key: "image", label: "Photo", kind: "image" }],
  },
  {
    key: "videos",
    label: "YouTube videos",
    kind: "rows",
    itemLabel: "Video",
    fields: [
      { key: "id", label: "YouTube video URL", kind: "youtube", hint: "Paste a youtube.com/watch?v=…, youtu.be/…, /embed/… or /shorts/… link (a bare video ID also works). The video plays when the visitor clicks Play." },
      { key: "thumb", label: "Thumbnail image", kind: "image", hint: "Alt text is the video title." },
      { key: "title", label: "Video title", kind: "text" },
      { key: "channel", label: "Channel name", kind: "text" },
    ],
  },
  { key: "channelImage", label: "Channel avatar (on every video)", kind: "image", altKey: "channelImageAlt" },
  { key: "channelImageAlt", label: "Channel avatar alt text", kind: "text" },
  { key: "watchOnLabel", label: "\"Watch on\" label (before the YouTube logo)", kind: "text" },
];
