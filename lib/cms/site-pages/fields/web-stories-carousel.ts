import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/**
 * Editable content of components/web-stories/WebStoriesCarousel.tsx (keys match its DEFAULT_CONTENT
 * except `stories`, which the page feeds from the Web Stories viewer's rows — edit stories there).
 */
export const FIELDS: HomeField[] = [
  { key: "logoImage", label: "Logo shown next to the story date", kind: "image", altKey: "logoAlt", size: size(64, 64) },
  { key: "logoAlt", label: "Logo alt text", kind: "text" },
  { key: "regionLabel", label: "Screen-reader label of the carousel", kind: "text" },
  { key: "prevLabel", label: "Screen-reader label of the previous button", kind: "text" },
  { key: "nextLabel", label: "Screen-reader label of the next button", kind: "text" },
];
