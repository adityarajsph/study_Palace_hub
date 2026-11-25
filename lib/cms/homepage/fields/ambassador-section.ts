import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable content of components/homepage/AmbassadorSection.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "titlePrefix", label: "Heading – start (dark)", kind: "text", hint: "Include a trailing space, e.g. \"Big Moment \"." },
  { key: "titleAccent", label: "Heading – blue highlight", kind: "text" },
  { key: "titleConnector", label: "Heading – middle (dark)", kind: "text", hint: "Include surrounding spaces, e.g. \" at \"." },
  { key: "titleSuffix", label: "Heading – green highlight", kind: "text" },
  { key: "introDropCap", label: "First paragraph – large first letter", kind: "text" },
  { key: "introHighlight", label: "First paragraph – blue text after the first letter", kind: "text" },
  { key: "introText", label: "First paragraph – remaining text (grey)", kind: "textarea", hint: "Start with a space if it continues the highlighted text." },
  { key: "body", label: "Second paragraph", kind: "textarea" },
  { key: "videoUrl", label: "YouTube video URL", kind: "youtube", hint: "Paste a youtube.com/watch?v=…, youtu.be/…, /embed/… or /shorts/… link. The video starts muted when the section scrolls into view; visitors can unmute or replay it. Leave empty for no video." },
  { key: "videoTitle", label: "Video title (accessibility)", kind: "text" },
];
