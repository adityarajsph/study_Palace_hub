import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/**
 * Editable fields of components/homepage/MBBSAbroad.tsx (keys = DEFAULT_CONTENT keys + `cards`).
 * `cards` are homepage presentation cards: until they are saved, the homepage shows the live
 * Countries catalogue and the editor loads those cards here. Editing, adding or removing a card
 * never creates, changes or deletes a country record.
 */
export const FIELDS: HomeField[] = [
  { key: "title", label: "Heading", kind: "text" },
  { key: "description", label: "Description", kind: "textarea" },
  { key: "tabs", label: "Tab labels", kind: "strings", itemLabel: "Tab", hint: "Tabs only change which tab is highlighted." },
  { key: "applyLabel", label: "Country card button label", kind: "text" },
  { key: "applyHref", label: "Country card button link (all cards)", kind: "url", hint: "Used by every card that has no link of its own, e.g. /contact-us. Leave empty for a button that goes nowhere (original)." },
  {
    key: "cards",
    label: "Country cards",
    kind: "rows",
    itemLabel: "Country card",
    source: "countries",
    titleKey: "name",
    maxItems: 30,
    hint: "Homepage cards only: the Countries list is not changed. Saved cards stay as set here; countries added to the site later can be added with “Add a country”.",
    fields: [
      { key: "name", label: "Country name", kind: "text" },
      { key: "flagImage", label: "Flag / icon image", kind: "image", altKey: "flagAlt", hint: "Shown next to the name. Remove it to show the emoji below instead.", size: size(96) },
      { key: "flagAlt", label: "Flag / icon alt text", kind: "text", hint: "Empty = “<country name> flag”." },
      { key: "flagEmoji", label: "Emoji flag (when there is no image)", kind: "text" },
      { key: "image", label: "Card photo", kind: "image", hint: "Alt text is the country name.", size: size(736, 640) },
      { key: "href", label: "Card link (Apply button)", kind: "url", hint: "Empty = the shared card button link above." },
    ],
  },
];
