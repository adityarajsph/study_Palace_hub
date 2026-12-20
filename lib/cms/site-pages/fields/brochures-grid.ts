import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/brochures/BrochuresGrid.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "heading", label: "Heading", kind: "text" },
  { key: "description", label: "Intro text", kind: "textarea" },
  {
    key: "brochures",
    label: "Brochures",
    kind: "rows",
    itemLabel: "Brochure",
    titleKey: "title",
    maxItems: 200,
    hint: "Shown 9 per page, in this order.",
    fields: [
      { key: "title", label: "Title", kind: "text" },
      { key: "description", label: "Description", kind: "textarea" },
      { key: "coverImage", label: "Cover image", kind: "image", hint: "Alt text is the title.", size: size(1062, 664) },
      { key: "fileUrl", label: "Brochure file (PDF)", kind: "file", hint: "The file downloaded by the button. Leave empty until the PDF is ready: the button is then shown without a link." },
      { key: "fileName", label: "Download file name", kind: "text", hint: "Suggested name for the downloaded file, e.g. SPH-Brochure-2025.pdf." },
      { key: "year", label: "Year", kind: "text", hint: "Used by the Year filter and shown on the button (\"Download Brochure 2025\")." },
      { key: "archived", label: "Archived (hidden from visitors)", kind: "boolean" },
    ],
  },
  { key: "searchPlaceholder", label: "Search box placeholder", kind: "text" },
  { key: "yearFilterLabel", label: "Year filter label", kind: "text" },
  { key: "allYearsLabel", label: "\"All years\" filter option", kind: "text" },
  { key: "clearAllLabel", label: "\"Clear all\" link text", kind: "text" },
  { key: "downloadLabel", label: "Download button text", kind: "text", hint: "The brochure's year is added after it." },
  { key: "noResultsText", label: "Result count text when nothing matches", kind: "text" },
  { key: "emptySearchText", label: "No matches message (desktop)", kind: "text" },
  { key: "emptyText", label: "No brochures message (desktop)", kind: "text" },
  { key: "emptySearchTextMobile", label: "No matches message (mobile)", kind: "text" },
  { key: "emptyTextMobile", label: "No brochures message (mobile)", kind: "text" },
];
