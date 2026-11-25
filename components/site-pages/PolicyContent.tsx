import type { JSONContent } from "@tiptap/core";
import StructuredContent from "@/components/cms/records/StructuredContent";
import OptionalImage from "@/components/ui/OptionalImage";

/**
 * Body of the information pages (Privacy Policy, Refund Policy, Social Awareness): an optional
 * "last updated" line, then ordered sections of heading + rich text (paragraphs, lists, links,
 * tables, images) + an optional image. Content comes only from the Website Pages CMS; the pages
 * ship with clearly marked placeholders and are never published automatically.
 */
export type PolicySection = { heading?: string; body?: JSONContent | null; image?: string; imageAlt?: string };

export const DEFAULT_CONTENT = {
  lastUpdated: "",
  sections: [] as PolicySection[],
};

export default function PolicyContent({ lastUpdated = DEFAULT_CONTENT.lastUpdated, sections = DEFAULT_CONTENT.sections }: { lastUpdated?: string; sections?: PolicySection[] }) {
  const visible = sections.filter((section) => section.heading?.trim() || section.body || section.image);
  return <section className="w-full bg-[#e8f0f9] px-4 py-12 sm:px-6 sm:py-16">
    <div className="mx-auto max-w-4xl rounded-2xl bg-white p-6 shadow-sm sm:p-10" data-policy-content>
      {lastUpdated.trim() && <p className="mb-6 text-sm font-medium text-slate-500">{lastUpdated}</p>}
      {visible.map((section, index) => <article key={index} className="border-b border-slate-100 py-6 first:pt-0 last:border-b-0 last:pb-0">
        {section.heading?.trim() && <h2 className="text-2xl font-bold leading-tight text-slate-900">{section.heading}</h2>}
        {section.body && <StructuredContent content={section.body} />}
        {section.image?.trim() && <div className="relative mt-4 aspect-[16/9] w-full overflow-hidden rounded-xl bg-slate-100"><OptionalImage src={section.image} alt={section.imageAlt ?? ""} fill sizes="(max-width: 896px) 100vw, 896px" className="object-cover" /></div>}
      </article>)}
    </div>
  </section>;
}
