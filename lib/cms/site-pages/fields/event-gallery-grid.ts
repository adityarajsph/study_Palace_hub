import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable fields of components/images/EventGalleryGrid.tsx (keys = its DEFAULT_CONTENT keys). */
export const FIELDS: HomeField[] = [
  { key: "badgeLabel", label: "Badge above the heading", kind: "text" },
  { key: "sectionTitle", label: "Heading", kind: "text" },
  {
    key: "photos",
    label: "Photos",
    kind: "rows",
    itemLabel: "Photo",
    hint: "Clicking a photo opens it full screen.",
    fields: [
      { key: "image", label: "Photo", kind: "image", hint: "Leave empty to keep the original photo at this position." },
      { key: "caption", label: "Caption", kind: "text", hint: "Optional. Replaces the \"Photo #N\" label and the alt text." },
    ],
  },
];
