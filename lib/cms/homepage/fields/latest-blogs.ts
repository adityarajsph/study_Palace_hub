import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable fields of components/homepage/LatestBlogs.tsx (keys = DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "eyebrow", label: "Small label above heading", kind: "text" },
  { key: "title", label: "Heading", kind: "text" },
  { key: "subtitle", label: "Subheading", kind: "text" },
  { key: "readMoreLabel", label: "\"Read Full Story\" button label", kind: "text" },
  { key: "count", label: "Number of latest Blogs displayed (1–12)", kind: "number", hint: "The newest published Blogs appear automatically (title, category, summary, image and link come from the Blog CMS). Default 6." },
];
