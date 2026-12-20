import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/collections/PreviousEventsSection.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "headingPrefix", label: "Heading text before the year", kind: "text", hint: "Each year's heading reads: <this text> <year> — <text after the year>." },
  { key: "headingSuffix", label: "Heading text after the year (green italic)", kind: "text" },
  {
    key: "groups",
    label: "Past events by year",
    kind: "rows",
    itemLabel: "Year",
    titleKey: "year",
    collapsible: true,
    hint: "A year whose events are all archived (or that has no events) is hidden.",
    fields: [
      { key: "year", label: "Year", kind: "text" },
      {
        key: "events",
        label: "Events",
        kind: "rows",
        itemLabel: "Event",
        titleKey: "city",
        collapsible: true,
        fields: [
          { key: "city", label: "Event title / city (card title)", kind: "text" },
          { key: "date", label: "Date (badge)", kind: "text", hint: "e.g. 17 JUNE" },
          { key: "venue", label: "Venue", kind: "text" },
          { key: "address", label: "Address", kind: "textarea" },
          { key: "image", label: "Photo", kind: "image", hint: "Choose an image from the Media Library; empty keeps the original photo.", size: size(834, 1112) },
          { key: "imageAlt", label: "Photo alt text", kind: "text", hint: "Describe the image for screen readers. Empty uses the city name." },
          { key: "registerHref", label: "Event link", kind: "url", allow: ["path", "https"], hint: "Optional. An empty destination keeps the card non-clickable." },
          { key: "archived", label: "Archived (hidden from visitors)", kind: "boolean" },
        ],
      },
    ],
  },
  { key: "viewAllLabel", label: "\"View All\" button label (mobile)", kind: "text" },
  { key: "showLessLabel", label: "\"Show Less\" button label (mobile)", kind: "text" },
];
