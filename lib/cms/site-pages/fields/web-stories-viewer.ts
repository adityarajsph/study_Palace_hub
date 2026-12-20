import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/web-stories/WebStoriesViewer.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  {
    key: "stories",
    label: "Web stories",
    kind: "rows",
    itemLabel: "Story",
    titleKey: "title",
    hint: "Each story is one full-size image with its date, title and description. The same stories also appear in the carousel below the viewer.",
    fields: [
      { key: "title", label: "Title", kind: "text" },
      { key: "date", label: "Date (as shown)", kind: "text", hint: "e.g. December 30, 2025" },
      { key: "description", label: "Description", kind: "textarea" },
      { key: "image", label: "Story image", kind: "image", hint: "Alt text is the title.", size: size(2170, 1040) },
      { key: "archived", label: "Archived (hidden from visitors)", kind: "boolean" },
    ],
  },
  { key: "regionLabel", label: "Screen-reader label of the viewer", kind: "text" },
  { key: "prevLabel", label: "Screen-reader label of the previous button", kind: "text" },
  { key: "nextLabel", label: "Screen-reader label of the next button", kind: "text" },
  { key: "showStoryLabel", label: "Screen-reader prefix of each story in the list", kind: "text", hint: "Read as \"<prefix> <story title>\"." },
  { key: "logoImage", label: "Logo on each story in the list", kind: "image", size: size(52, 52) },
];
