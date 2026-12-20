/**
 * Blog-equivalent SEO for the 13 "MBBS in {Country}" Country Pages (cms_pages.content_type = 'page', owned by a
 * country whose slug is listed below; edited in the Country Page editor). A thin adapter over the Blog SEO engine
 * (lib/cms/blogs/seo): same checklist types and weighting, canonical rule and JSON-LD serializer, fed with Country Page
 * content. Pure and client-safe: used by the editor, the admin API, the public country route and the sitemap.
 *
 * Storage (no migration): every value lives in the page's existing SEO object (`seo` in the cms_page_versions snapshot,
 * so drafts, publishing and version history work unchanged). On publish, the canonical and social image also go to the
 * existing cms_seo.canonical_url / og_image columns. The public route reads the other values from the latest published
 * snapshot. Every other country page keeps the plain {title, description, keywords} form.
 */
import { z } from "zod";
import { customCanonicalUrl, scoreReadiness, siteOrigin, type ContentReadiness, type ReadinessCategory, type SeoCheck, type SeoStatus } from "@/lib/cms/blogs/seo";
import { jsonLdText } from "@/lib/seo/jsonld";
import type { CountryPageContent } from "@/lib/cms/country-page-schema";
import { isSafeCountryImage } from "@/lib/cms/validation";

// Same global setting as lib/cms/validation.ts (browser CSP forbids eval); Zod reads it when a schema is created.
z.config({ jitless: true });

/** Country record slugs whose Country Page gets the Blog-equivalent SEO panel, metadata, JSON-LD and sitemap rules. */
export const MBBS_COUNTRY_PAGE_SLUGS = [
  "mbbs-in-russia", "mbbs-in-india", "mbbs-in-china", "mbbs-in-ukraine", "mbbs-in-philippines", "mbbs-in-bangladesh",
  "mbbs-in-kyrgyzstan", "mbbs-in-nepal", "mbbs-in-georgia", "mbbs-in-armenia", "mbbs-in-uzbekistan",
  "mbbs-in-kazakhstan", "mbbs-in-tajikistan",
] as const;
const SLUGS = new Set<string>(MBBS_COUNTRY_PAGE_SLUGS);
export const isMbbsCountryPageSlug = (slug: string | null | undefined) => typeof slug === "string" && SLUGS.has(slug);

/** Structured-data types offered: a destination guide is a WebPage; "Article" for an editorial write-up. Not BlogPosting. */
export const COUNTRY_PAGE_SCHEMA_TYPES = ["WebPage", "Article"] as const;

/**
 * The Blog-parity fields, all optional so every existing snapshot ({title, description, keywords}) stays valid.
 * Supporting keywords are the existing comma-separated `keywords` field (no second copy). Limits match the Blog panel.
 * `tags` are separate editorial labels: stored with the page SEO, never merged into keywords.
 */
export const countryPageSeoExtraShape = {
  primaryKeyword: z.string().trim().max(120).optional(),
  canonical: z.string().trim().max(500).refine((value) => value === "" || customCanonicalUrl(value) !== null, "Use a site path (/…) or an HTTPS address").optional(),
  ogTitle: z.string().trim().max(200).optional(),
  ogDescription: z.string().trim().max(400).optional(),
  ogImage: z.string().trim().max(1_000).refine((value) => value === "" || isSafeCountryImage(value), "Choose an image from the Media Library").optional(),
  robotsIndex: z.boolean().optional(),
  robotsFollow: z.boolean().optional(),
  schemaType: z.enum(COUNTRY_PAGE_SCHEMA_TYPES).optional(),
  /** Editorial tags (same limits as Blog tags). Never written to meta keywords. */
  tags: z.array(z.string().trim().min(1).max(80)).max(30)
    .refine((tags) => new Set(tags.map((tag) => tag.toLocaleLowerCase())).size === tags.length, "Each tag can be used only once").optional(),
};
export const COUNTRY_PAGE_SEO_EXTRA_KEYS = Object.keys(countryPageSeoExtraShape) as Array<keyof typeof countryPageSeoExtraShape>;
export type CountryPageSeoExtra = z.infer<z.ZodObject<typeof countryPageSeoExtraShape>>;
/** The full SEO object of a page (existing three fields plus the optional extras). */
export type CountryPageFullSeo = { title: string; description: string; keywords: string } & CountryPageSeoExtra;

/** Keeps only the existing three fields: what a page outside the 13 may store. */
export const basicSeo = (seo: CountryPageFullSeo) => ({ title: seo.title, description: seo.description, keywords: seo.keywords });

/** Tolerant reader for a stored snapshot's SEO extras: unknown or malformed values are dropped field by field. */
export function readCountryPageSeoExtra(value: unknown): CountryPageSeoExtra {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, unknown> = {};
  for (const key of COUNTRY_PAGE_SEO_EXTRA_KEYS) {
    const parsed = countryPageSeoExtraShape[key].safeParse((value as Record<string, unknown>)[key]);
    if (parsed.success && parsed.data !== undefined) out[key] = parsed.data;
  }
  return out as CountryPageSeoExtra;
}

const MARKUP = /\*\*|==|\+\+/g;
const plain = (value: string) => value.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(MARKUP, "").replace(/\s+/g, " ").trim();
export const parseKeywordList = (text: string) => text.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 20);

/** Readable text of the visible components (markup removed). */
export function countryPageText(content: CountryPageContent): string {
  const parts: string[] = [];
  if (content.hero.visible) parts.push(content.hero.title, content.hero.subtitle);
  if (content.intro.visible) parts.push(content.intro.heading, ...content.intro.paragraphs);
  if (content.why.visible) parts.push(content.why.heading, ...content.why.points, ...content.why.benefits, content.why.outro);
  if (content.eligibility.visible) parts.push(content.eligibility.heading, ...content.eligibility.cards.flatMap((card) => [card.title, card.description]));
  if (content.durations.visible) parts.push(...content.durations.stages.flatMap((stage) => [stage.title, stage.description]));
  if (content.documents.visible) parts.push(content.documents.heading, ...content.documents.intro, ...content.documents.items.map((item) => item.label));
  if (content.admission.visible) parts.push(content.admission.heading, ...content.admission.steps.flatMap((step) => [step.title, step.description]));
  if (content.about.visible) parts.push(content.about.heading, content.about.subtitle, ...content.about.paragraphs, ...content.about.facts.map((fact) => `${fact.label} ${fact.value}`));
  if (content.faq.visible) parts.push(content.faq.heading, ...content.faq.items.flatMap((item) => [item.question, item.answer]));
  return plain(parts.join(" "));
}
function countryPageLinks(content: CountryPageContent): string[] {
  const raw = JSON.stringify(content);
  return [...raw.matchAll(/\[[^\]]*\]\(([^)\s"]+)\)/g)].map((match) => match[1]);
}
/** Visible FAQ entries (structured data only mirrors what readers can see). */
export const countryPageFaqs = (content: CountryPageContent) => content.faq.visible
  ? content.faq.items.map((item) => ({ question: plain(item.question), answer: plain(item.answer) })).filter((item) => item.question && item.answer)
  : [];

/** Automatic values = the existing public rules (title "{hero title} | Study Palace Hub", description = hero subtitle). */
export const autoCountryPageTitle = (content: CountryPageContent, countryName: string) => `${content.hero.title.trim() || `MBBS in ${countryName}`} | Study Palace Hub`;
export function autoCountryPageDescription(content: CountryPageContent, countryName: string): string {
  const source = plain(content.hero.subtitle) || `Study MBBS in ${countryName} with Study Palace Hub.`;
  if (source.length <= 158) return source;
  const cut = source.slice(0, 155);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 120)).trim()}…`;
}

/** Content Readiness for a Country Page: the Blog checklist adapted to the country design (no author/category checks). */
export function countryPageReadiness(content: CountryPageContent, seo: CountryPageFullSeo, countryName: string, path: string): ContentReadiness {
  const keyword = (seo.primaryKeyword ?? "").trim().toLowerCase();
  const title = seo.title.trim() || autoCountryPageTitle(content, countryName);
  const description = seo.description.trim() || autoCountryPageDescription(content, countryName);
  const body = countryPageText(content);
  const words = body.split(" ").filter(Boolean).length;
  const links = countryPageLinks(content);
  const internal = links.filter((url) => url.startsWith("/") && !url.startsWith("//"));
  const external = links.filter((url) => /^https:\/\//i.test(url));
  const canonical = (seo.canonical ?? "").trim();
  const faqs = countryPageFaqs(content);
  const checks: SeoCheck[] = [];
  const add = (category: ReadinessCategory, id: string, label: string, status: SeoStatus, detail: string, field: string) => checks.push({ id, label, status, detail, field, category });

  if (!content.hero.title.trim()) add("title", "title", "Hero title", "fix", "Add a hero title (it is the page's main heading).", "hero");
  else add("title", "title", "Hero title", "good", "The page has a main heading.", "hero");
  if (keyword) add("title", "keyword-title", "Focus keyword in title", title.toLowerCase().includes(keyword) ? "good" : "improve", title.toLowerCase().includes(keyword) ? "The SEO title mentions your focus keyword." : "Consider using the focus keyword naturally in the title.", "seo.title");
  else add("title", "keyword", "Focus keyword", "improve", "Add a focus keyword to get topic suggestions (optional).", "primaryKeyword");
  if (title.length > 70) add("title", "title-length", "SEO title length", "improve", `${title.length} characters: search results usually show about 50–60.`, "seo.title");

  add("description", "description", "SEO description", description ? "good" : "improve", seo.description.trim() ? "Your SEO description is available." : "Using the hero subtitle automatically.", "seo.description");

  add("url", "slug", "Web address", "good", path, "seo.canonical");

  add("content", "page-content", "Page content", words >= 300 ? "good" : "improve", words >= 300 ? `${words} words across the visible components.` : `Only ${words} words: a fuller country guide helps students.`, "intro");
  if (keyword && words) add("content", "keyword-content", "Focus keyword in content", body.toLowerCase().includes(keyword) ? "good" : "improve", body.toLowerCase().includes(keyword) ? "The page content covers your focus keyword." : "The focus keyword does not appear in the page content.", "intro");
  add("content", "faq", "FAQs", faqs.length >= 2 ? "good" : "improve", faqs.length >= 2 ? `${faqs.length} visible questions (also shared with search engines).` : "Add at least two FAQs to answer common student questions.", "faq");

  add("images", "hero-image", "Banner image", content.hero.imageUrl ? "good" : "improve", content.hero.imageUrl ? "A banner image is set (also used when sharing)." : "Add a banner image (also used when sharing).", "hero");
  if (content.intro.visible && content.intro.imageUrl) add("images", "intro-alt", "Image descriptions", content.intro.imageAlt.trim() ? "good" : "improve", content.intro.imageAlt.trim() ? "The introduction photo is described." : "Describe the introduction photo (ALT text).", "intro");

  add("internal", "internal-links", "Internal links", internal.length ? "good" : "improve", internal.length ? `${internal.length} link(s) to other StudyPalaceHub pages.` : "Link to a related university or page where useful.", "intro");
  add("external", "external-links", "Official references", external.length ? "good" : "improve", external.length ? `${external.length} external reference(s).` : "Add an official reference (e.g. a regulator) where appropriate (optional).", "intro");

  if (canonical && !customCanonicalUrl(canonical)) add("technical", "canonical", "Preferred URL", "fix", "The preferred (canonical) URL must be a site path or an HTTPS address.", "seo.canonical");
  else add("technical", "canonical", "Preferred URL", "good", canonical ? "Custom preferred URL set (advanced)." : "Automatic: this page's own address.", "seo.canonical");
  add("technical", "indexing", "Search visibility", seo.robotsIndex === false ? "improve" : "good", seo.robotsIndex === false ? "Hidden from search results (noindex); it is also left out of the sitemap." : "Shown in search results.", "seo.robotsIndex");
  add("technical", "structured-data", "Page details for search engines", "good", "Generated automatically from the title, description, banner image and visible FAQs.", "seo.description");
  return scoreReadiness(checks);
}

const absolute = (value: string) => !value ? "" : value.startsWith("/") ? `${siteOrigin()}${value}` : value;
/** Absolute canonical: a valid custom value, else the address the page is served at. */
export const countryPageCanonical = (seo: Pick<CountryPageFullSeo, "canonical">, path: string) => customCanonicalUrl((seo.canonical ?? "").trim()) ?? `${siteOrigin()}${path}`;

/** Next.js metadata (plain object) for one of the 13 pages served at `path`. `fallbackImage`: the country record image. */
export function countryPageSeoMetadata(content: CountryPageContent, seo: CountryPageFullSeo, countryName: string, path: string, fallbackImage: string | null) {
  const title = seo.title.trim() || autoCountryPageTitle(content, countryName);
  const description = seo.description.trim() || autoCountryPageDescription(content, countryName);
  const socialTitle = (seo.ogTitle ?? "").trim() || title;
  const socialDescription = (seo.ogDescription ?? "").trim() || description;
  const image = absolute((seo.ogImage ?? "").trim() || content.hero.imageUrl || fallbackImage || "");
  const keywords = parseKeywordList(seo.keywords);
  return {
    title, description, keywords: keywords.length ? keywords : undefined,
    alternates: { canonical: countryPageCanonical(seo, path) },
    robots: { index: seo.robotsIndex !== false, follow: seo.robotsFollow !== false },
    openGraph: { type: "website" as const, title: socialTitle, description: socialDescription, url: `${siteOrigin()}${path}`, siteName: "Study Palace Hub", images: image ? [{ url: image, alt: content.hero.title || title }] : undefined },
    twitter: { card: image ? "summary_large_image" as const : "summary" as const, title: socialTitle, description: socialDescription, images: image ? [image] : undefined },
  };
}

/** JSON-LD: WebPage (default) or Article, BreadcrumbList, and FAQPage when at least two visible FAQs exist. */
export function countryPageStructuredData(content: CountryPageContent, seo: CountryPageFullSeo, countryName: string, path: string, meta: { publishedAt: Date | null; updatedAt: Date | null }) {
  const url = `${siteOrigin()}${path}`;
  const type = seo.schemaType ?? "WebPage";
  const image = absolute((seo.ogImage ?? "").trim() || content.hero.imageUrl);
  const publisher = { "@type": "Organization", name: "Study Palace Hub", url: `${siteOrigin()}/` };
  const name = seo.title.trim() || autoCountryPageTitle(content, countryName);
  const common = {
    "@context": "https://schema.org", "@type": type, url, description: seo.description.trim() || autoCountryPageDescription(content, countryName),
    image: image ? [image] : undefined, datePublished: meta.publishedAt?.toISOString(), dateModified: meta.updatedAt?.toISOString(),
    inLanguage: "en", publisher, about: { "@type": "Country", name: countryName },
  };
  const main = type === "Article"
    ? { ...common, headline: (content.hero.title || name).slice(0, 110), mainEntityOfPage: url, author: publisher }
    : { ...common, name, isPartOf: { "@type": "WebSite", name: "Study Palace Hub", url: `${siteOrigin()}/` } };
  const graph: Record<string, unknown>[] = [main, {
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteOrigin()}/` },
      { "@type": "ListItem", position: 2, name: "Countries", item: `${siteOrigin()}/countries` },
      { "@type": "ListItem", position: 3, name: plain(content.hero.title) || `MBBS in ${countryName}`, item: url },
    ],
  }];
  const faqs = countryPageFaqs(content);
  if (faqs.length >= 2) graph.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map((faq) => ({ "@type": "Question", name: faq.question, acceptedAnswer: { "@type": "Answer", text: faq.answer } })) });
  return graph;
}
export const countryPageJsonLd = jsonLdText;
