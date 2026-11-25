import type { HomeField } from "@/lib/cms/homepage-fields";

/** Editable content of components/homepage/TestimonialsSection.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "title", label: "Heading", kind: "text" },
  { key: "subtitle", label: "Subheading", kind: "textarea" },
  {
    key: "testimonials",
    label: "Student video testimonials",
    kind: "rows",
    itemLabel: "Testimonial",
    fields: [
      { key: "name", label: "Student name", kind: "text" },
      { key: "role", label: "Role / university", kind: "text" },
      { key: "quote", label: "Quote", kind: "textarea" },
      { key: "video", label: "YouTube video URL", kind: "youtube", hint: "Paste a youtube.com/watch?v=…, youtu.be/…, /embed/… or /shorts/… link. The active slide plays muted until the visitor unmutes it. Leave empty for no video." },
    ],
  },
];
