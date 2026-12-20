"use client";

/**
 * "Search preview (SEO)" of the Country Page editor for the 13 MBBS country pages (lib/cms/country-page-seo): the
 * shared Blog SEO panel (SeoPanel) fed by a Country Page adapter. The page's SEO object already uses the panel's keys
 * (title, description, canonical, ogTitle, ogDescription, ogImage, robotsIndex, robotsFollow, schemaType,
 * primaryKeyword); supporting keywords are the existing comma-separated `keywords` field. Values are saved with the
 * page's draft and go live when the page is published, like every other field of this editor.
 */
import TagChipsInput from "@/components/cms/records/seo/TagChipsInput";
import SeoPanel, { seoHelpClass, type SeoPanelCopy } from "@/components/cms/records/seo/SeoPanel";
import type { CountryPageContent } from "@/lib/cms/country-page-schema";
import { autoCountryPageDescription, autoCountryPageTitle, countryPageReadiness, parseKeywordList, type CountryPageFullSeo } from "@/lib/cms/country-page-seo";

const COPY: SeoPanelCopy = {
  titleReset: "Use Hero Title", titlePlaceholder: "Uses the hero title", titleFallback: (autoTitle) => autoTitle,
  descriptionReset: "Use Hero Subtitle", descriptionPlaceholder: "Uses the hero subtitle", descriptionFallback: "Add a hero subtitle so search engines have a description.",
  descriptionHelp: "A short summary of this country page for search results.",
  keywordHelp: "The main topic of this page. Use it naturally; repeating it does not help.",
  canonicalHelp: "Leave automatic unless your SEO specialist requests a different preferred URL. A page that points elsewhere is left out of the sitemap.",
  visibilityName: "country-page-search-visibility", followLabel: "Let search engines follow the links on this page",
  schemaLabel: "Page type for search engines", schemaDefault: "WebPage",
  schemaOptions: [["WebPage", "Information page (recommended)"], ["Article", "Article"]],
  schemaHelp: "Page details (name, description, banner image, dates, breadcrumbs and visible FAQs) are generated automatically from the published page.",
  socialImageHelp: (custom, fallback) => custom ? "A separate social image is set." : fallback ? "Uses the banner image automatically." : "Add a banner image or a social image.",
  socialHelp: "Used when the page is shared on social networks and messaging apps (large image card). Changes go live when you publish the page.",
  mediaFolder: "/countries/",
};
const SECTION_FIELDS = new Set(["hero", "intro", "why", "eligibility", "durations", "documents", "admission", "about", "faq"]);

export default function CountryPageSeoPanel({ seo, onChange, content, countryName, publicPath, onSelectComponent }: {
  seo: CountryPageFullSeo; onChange: (next: CountryPageFullSeo) => void; content: CountryPageContent; countryName: string;
  /** Address the page is served at (from the editor API). */
  publicPath: string;
  onSelectComponent: (key: string) => void;
}) {
  const panelSeo: Record<string, unknown> = { ...seo };
  return <SeoPanel
    seo={panelSeo} onSeoChange={(next) => onChange({ ...seo, ...(next as Partial<CountryPageFullSeo>) })}
    primaryKeyword={seo.primaryKeyword ?? ""} onPrimaryKeywordChange={(primaryKeyword) => onChange({ ...seo, primaryKeyword })}
    secondaryKeywords={parseKeywordList(seo.keywords)} onSecondaryKeywordsChange={(keywords) => onChange({ ...seo, keywords: keywords.join(", ") })}
    readiness={countryPageReadiness(content, seo, countryName, publicPath)}
    autoTitle={autoCountryPageTitle(content, countryName)} autoDescription={autoCountryPageDescription(content, countryName)}
    path={publicPath} fallbackImage={content.hero.imageUrl} errors={{}} copy={COPY}
    onOpenSettings={(field) => { if (SECTION_FIELDS.has(field)) onSelectComponent(field); }}
    rootProps={{ "data-country-page-seo-panel": true }}
    advancedExtra={<div>
      <p className="block text-xs font-semibold text-slate-700">Tags <span className="font-normal text-slate-500">(optional)</span></p>
      <TagChipsInput tags={seo.tags ?? []} onChange={(tags) => onChange({ ...seo, tags })} label="Tags" />
      <span className={seoHelpClass}>Press Enter or type a comma to add a tag. Saved with the page draft; visitors get them only after you publish. Tags are not added to meta keywords.</span>
    </div>}
    addressExtra={<span className={seoHelpClass}>The web address follows the country record (Countries › edit country). The automatic preferred URL is always the address this page is served at.</span>}
  />;
}
