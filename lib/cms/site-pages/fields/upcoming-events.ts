import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable content of components/collections/UpcomingEventsGrid.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "headingStart", label: "Heading (bold part)", kind: "text" },
  { key: "headingAccent", label: "Heading (italic part)", kind: "text" },
  {
    key: "events",
    label: "Upcoming events",
    kind: "rows",
    itemLabel: "Event",
    titleKey: "city",
    collapsible: true,
    fields: [
      { key: "city", label: "Event title / city (card title)", kind: "text" },
      { key: "date", label: "Day", kind: "text", hint: "Shown before the month, e.g. \"16,\" or \"9th,\"." },
      { key: "month", label: "Month", kind: "text", hint: "Shown in bold after the day, e.g. May." },
      { key: "time", label: "Time", kind: "text", hint: "e.g. 12:00 PM ONWARDS" },
      { key: "venue", label: "Venue", kind: "text" },
      { key: "address", label: "Address", kind: "textarea" },
      { key: "image", label: "Photo", kind: "image", hint: "Choose an image from the Media Library; empty keeps the original photo.", size: size(1112, 1124) },
      { key: "imageAlt", label: "Photo alt text", kind: "text", hint: "Describe the image for screen readers. Empty uses the city name." },
      { key: "category", label: "Category", kind: "text", hint: "Must match a filter tab label (e.g. Medical or Guidance) for the event to appear under that tab." },
      { key: "registerHref", label: "Registration / details link", kind: "url", allow: ["path", "https"], hint: "Makes the whole card clickable. Leave empty for a card without a link." },
      { key: "archived", label: "Archived (hidden from visitors)", kind: "boolean" },
    ],
  },
  { key: "filters", label: "Filter tabs (mobile)", kind: "strings", itemLabel: "Tab", hint: "The first tab shows every event; each other tab shows events whose category equals the tab label." },
  { key: "viewAllLabel", label: "\"View All\" button label (mobile)", kind: "text" },
  { key: "showLessLabel", label: "\"Show Less\" button label (mobile)", kind: "text" },
];
