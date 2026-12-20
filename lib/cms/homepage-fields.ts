import type { ImageSizeGuide } from "@/lib/cms/image-guidance";
import type { CmsImageUsage } from "@/lib/cms/image-optimizer";
/**
 * Editor field specs for homepage components (pure, client- and server-safe). Each homepage
 * component exports `DEFAULT_CONTENT` (its original content) and accepts the same keys as props;
 * `lib/cms/homepage/fields/<component>.ts` describes which of those keys the admin can edit.
 *
 * Kinds:
 *   text / textarea   string
 *   url               link destination; `allow` limits the accepted kinds (default: all of
 *                     site path "/contact-us", in-page "#anchor", https://, mailto:, tel:)
 *   youtube           YouTube video link (watch, youtu.be, embed, shorts, nocookie) or video ID
 *   slug              URL segment (lowercase-kebab-case); unique within its list of rows
 *   file              downloadable document (PDF from the Media Library, a site path to a .pdf, or https://)
 *   image             image source string; "" keeps the component's original image
 *   number / boolean  number / boolean
 *   select            one of `options` (stored as the option value)
 *   richtext          rich text document (Tiptap JSON, validated by richContentDocumentSchema and
 *                     rendered by components/cms/records/StructuredContent.tsx): headings,
 *                     paragraphs, lists, links, images, tables
 *   strings           string[] (one entry per item)
 *   rows              array of objects described by `fields`. `source: "countries"` = when the
 *                     key is absent the component shows the live Countries catalogue; the editor
 *                     loads those cards into the field so they can be edited.
 */
export type HomeLinkKind = "path" | "anchor" | "https" | "mailto" | "tel";

export type HomeField =
  | { key: string; label: string; kind: "text" | "textarea" | "number" | "boolean" | "youtube" | "slug" | "file" | "richtext"; hint?: string }
  | { key: string; label: string; kind: "url"; hint?: string; allow?: HomeLinkKind[] }
  /** Blog listing presentation (pinned order + featured override) over the published Blog CMS articles. */
  | { key: string; label: string; kind: "blog-articles"; hint?: string }
  /** Historical data kept as stored (validated as any value), never shown in the editor and never a source of public content. */
  | { key: string; label: string; kind: "legacy"; hint?: string }
  | { key: string; label: string; kind: "image"; hint?: string; /** key of the sibling alt-text field */ altKey?: string; /** recommended upload size (lib/cms/image-guidance.ts) */ size?: ImageSizeGuide; /** optimiser profile for the upload; omitted = guessed from the label (components/cms/media/uploadMedia.ts) */ usage?: CmsImageUsage }
  | { key: string; label: string; kind: "select"; options: ReadonlyArray<{ value: string; label: string }>; hint?: string }
  | { key: string; label: string; kind: "strings"; itemLabel: string; hint?: string; maxItems?: number }
  | { key: string; label: string; kind: "rows"; itemLabel: string; fields: HomeField[]; hint?: string; maxItems?: number; source?: "countries"; /** row field shown as the row's title in the editor */ titleKey?: string; /** Render repeatable items as compact expandable cards. */ collapsible?: boolean };
