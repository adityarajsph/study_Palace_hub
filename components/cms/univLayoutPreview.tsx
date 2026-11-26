"use client";

/**
 * University-page FE preview for the CMS dashboard (right pane fallback when a
 * live route is not selected). Composes the REAL section components — the same
 * ones `getOptions()` (components/universities/univNav.tsx) wires on the live
 * route — in the order defined by the entry's sections, so editor changes
 * (add/remove/reorder/label/visible/heading/body) show up on the preview.
 *
 * Per-section edits overlay the components' DEFAULT_CONTENT through
 * `universityDefaults` (the sample university's own facts are left out for every other
 * university); empty inputs keep the remaining default copy.
 */
import RussiaBanner from "@/components/countries/mbbs-russia/RussiaBanner";
import OptionalImage from "@/components/ui/OptionalImage";
import { imageSource } from "@/lib/image-source";
import UnivNav, { SECTION_SCROLL_CLASS, type UnivOption } from "@/components/universities/univNav";
import StudentTestimonials from "@/components/universities/studentTestimonials";
import Faq from "@/components/ui/Faq";
import EventContactForm from "@/components/images/EventContactForm";
import { SAMPLE_ONLY_SECTION_TYPES, isSampleUniversityName, slugToUniversityName } from "@/components/universities/universityName";
import { inheritedSectionForDisplay } from "@/components/universities/inheritedContent";
import { getSectionOption } from "./sectionOptions";
import { UNIVERSITY_SECTION_IMAGES } from "./sectionFieldSchemas";
import type { Entry, Section } from "@/types/types";
import type { UniversityPageItem } from "@/lib/cms/validation";
import { sectionDisplayState, type SectionDisplayState } from "@/lib/cms/section-content";

/** Components whose shipped defaults are placeholders (sample quotes): never shown as content. */
const PLACEHOLDER_ONLY_TYPES: ReadonlySet<string> = new Set(["testimonials"]);
import { memo, useMemo, type ReactNode } from "react";
import {
  UNIVERSITY_SECTIONS,
  SectionErrorBoundary,
  buildSectionProps,
} from "./universitySectionRegistry";

type UnivLayoutPreviewProps = {
  selected: Entry;
  sections: Section[];
  clearDefaults?: boolean;
  /**
   * "public" (default): exactly what visitors see — hidden components and, on pages that do not
   * use the original design defaults, components without content are left out.
   * "editor": every stored component in order; hidden and empty ones appear as editor-only
   * placeholders, and each component can be selected for editing.
   */
  mode?: "public" | "editor";
  selectedId?: string | null;
  onSelect?: (sectionId: string) => void;
};

/** Non-empty trimmed text, or "". */
const textOf = (value: unknown): string => typeof value === "string" ? value.trim() : "";
/** A storable image URL. Build-hashed `/_next/` asset paths are never persisted or trusted. */
const imageOf = (value: unknown): string | undefined => {
  const url = textOf(value);
  if (!url || url.startsWith("/_next/")) return undefined;
  // Half-typed or malformed URLs (e.g. while editing) never reach next/image.
  const usable = imageSource(url);
  return typeof usable === "string" ? usable : undefined;
};
/** Design-only keys (icons, colours, legacy images) inherited pages keep from the original component. */
const DESIGN_KEYS = ["icon", "color", "tone", "imageSrc", "imageAlt", "logoSrc", "logoAlt"] as const;
const DURATION_COLORS = ["#2f6dff", "#ff7a18"];
/** One-per-line list fields; blank lines typed in the editor are not rendered. */
const LIST_KEYS = ["paragraphs", "checklist", "pathwaysParagraphs", "messPoints", "trainingHighlights"];
/** Flat CMS keys of Why Choose Us -> props of its embedded training card. */
const TRAINING_FIELDS: Record<string, string> = { trainingTitleGreen: "titleGreen", trainingTitleBlue: "titleBlue", trainingIntro: "intro", trainingHighlights: "highlights" };

type SectionItem = UniversityPageItem;
const isItem = (item: unknown): item is SectionItem =>
  typeof item === "object" && item !== null && !Array.isArray(item) &&
  typeof (item as { title?: unknown }).title === "string" && typeof (item as { description?: unknown }).description === "string";

/** DOM id of one rendered component instance, built from its persistent section id (never from its label). */
export const universitySectionTarget = (sectionId: string) => `university-section-${sectionId}`;

/* ---------- one section ---------- */
/** Memoised: while editing, only the component whose data changed re-renders. */
const UniversitySection = memo(function UniversitySection({ section, name, clearDefaults = false, editor = false, legacyAnchor = false }: { section: Section; name: string; clearDefaults?: boolean; editor?: boolean; legacyAnchor?: boolean }) {
  const option = getSectionOption(section.type);
  const anchor = option?.anchor ?? "";
  const def = UNIVERSITY_SECTIONS[section.type];
  const fields = option?.fields;

  /** build props: registry defaults -> entry's raw data -> heading/body alias -> mapped lists */
  function propsFor(type: string): Record<string, unknown> {
    const overrideProps: Record<string, unknown> = { ...section.data };
    // heading/body are editor aliases for the prop named in `fields` (which may itself be
    // "heading"). Blank aliases never overwrite authored component fields.
    const heading = textOf(section.data.heading);
    const body = typeof section.data.body === "string" && section.data.body.trim() ? section.data.body : "";
    delete overrideProps.heading;
    delete overrideProps.body;
    if (fields?.heading && heading) overrideProps[fields.heading] = heading;
    if (fields?.body && body) overrideProps[fields.body] = fields.bodyList ? body.split("\n").filter(Boolean) : body;
    for (const key of LIST_KEYS) {
      const value = overrideProps[key];
      if (Array.isArray(value)) overrideProps[key] = value.filter((line): line is string => typeof line === "string" && line.trim() !== "");
    }

    /** Inherited (non-cleared) pages keep the original design attributes at the same position. */
    const withDesign = (prop: string, rows: Array<Record<string, unknown>>) => {
      const compact = rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key, value]) =>
        value !== undefined && !(value === "" && (DESIGN_KEYS as readonly string[]).includes(key)))));
      if (clearDefaults) return compact;
      const original = UNIVERSITY_SECTIONS[type]?.defaults[prop];
      const originalRows = Array.isArray(original) ? original as Array<Record<string, unknown>> : [];
      return compact.map((row, index) => {
        const design = Object.fromEntries(DESIGN_KEYS.flatMap((key) => originalRows[index]?.[key] !== undefined ? [[key, originalRows[index][key]]] : []));
        return { ...design, ...row };
      });
    };
    const items = Array.isArray(section.data.items) ? section.data.items.filter(isItem) : null;
    if (items) {
      const fixedIcon = clearDefaults ? "file-text" : undefined;
      if (type === "eligibility") overrideProps.criteria = withDesign("criteria", items.map((item) => ({ title: item.title, description: item.description })));
      if (type === "admission-process") overrideProps.steps = withDesign("steps", items.map((item) => ({ title: item.title, description: item.description, icon: fixedIcon })));
      if (type === "why-choose-us") overrideProps.reasons = withDesign("reasons", items.map((item) => ({ title: item.title, description: item.description })));
      if (type === "documents") overrideProps.items = withDesign("items", items.map((item) => ({ title: item.title, icon: fixedIcon })));
      if (type === "benefits") overrideProps.benefits = withDesign("benefits", items.map((item) => ({ title: item.title, description: item.description })));
      if (type === "faculty") overrideProps.items = withDesign("items", items.map((item) => ({ label: item.title, department: item.department, designation: item.designation, description: item.description, imageSrc: imageOf(item.imageUrl), imageAlt: item.imageAlt, href: item.href })));
      if (type === "accreditation") {
        const defaultCards = (UNIVERSITY_SECTIONS.accreditation.defaults.cards as Array<Record<string, unknown>> | undefined) ?? [];
        overrideProps.cards = withDesign("cards", items.map((item, index) => ({
          title: item.title,
          description: item.description,
          icon: !item.icon || item.icon === "inherit" ? (clearDefaults ? defaultCards[index]?.icon ?? "badge-check" : undefined) : item.icon,
          logoSrc: imageOf(item.imageUrl),
          logoAlt: item.imageAlt,
          href: item.href,
        })));
      }
      if (type === "events") overrideProps.eventItems = withDesign("eventItems", items.map((item) => ({ title: item.title, description: item.description, date: item.date, imageSrc: imageOf(item.imageUrl), imageAlt: item.imageAlt, href: item.href })));
      if (type === "hostel-facilities") overrideProps.features = withDesign("features", items.map((item) => ({ title: item.title, description: item.description, imageSrc: imageOf(item.imageUrl), imageAlt: item.imageAlt })));
      if (type === "fmge-classes") overrideProps.features = withDesign("features", items.map((item) => ({ label: item.title })));
      if (type === "mbbs-duration") overrideProps.stages = withDesign("stages", items.map((item, index) => ({
        duration: textOf(item.duration) || item.title,
        title: item.title,
        description: item.description,
        label: item.description || item.title,
        color: clearDefaults ? DURATION_COLORS[index % DURATION_COLORS.length] : undefined,
      })));
    }
    // The component's one replaceable photo: data.imageUrl/imageAlt -> its own prop names.
    const sectionImage = imageOf(section.data.imageUrl);
    const sectionImageAlt = textOf(section.data.imageAlt);
    const imageSlot = UNIVERSITY_SECTION_IMAGES[type];
    delete overrideProps.imageUrl;
    if (imageSlot?.altProp !== "imageAlt") delete overrideProps.imageAlt;
    const imageTarget: Record<string, unknown> = {};
    if (imageSlot && sectionImage) imageTarget[imageSlot.srcProp] = sectionImage;
    if (imageSlot?.altProp && (sectionImageAlt || sectionImage)) imageTarget[imageSlot.altProp] = sectionImageAlt || (type === "overview" ? "University campus" : imageSlot.label);
    if (type === "why-choose-us") {
      // Embedded "Advanced Clinical Training & Labs" card.
      const training: Record<string, unknown> = { ...imageTarget };
      for (const [key, prop] of Object.entries(TRAINING_FIELDS)) {
        if (overrideProps[key] !== undefined) training[prop] = overrideProps[key];
        delete overrideProps[key];
      }
      if (clearDefaults) {
        for (const prop of ["titleGreen", "titleBlue", "intro"]) training[prop] ??= "";
        training.highlights ??= [];
        const highlights = training.highlights as unknown[];
        overrideProps.showTraining = Boolean(textOf(training.titleGreen) || textOf(training.titleBlue) || textOf(training.intro) || highlights.length);
      }
      overrideProps.training = training;
    } else {
      Object.assign(overrideProps, imageTarget);
    }
    if (type === "fees-structure") {
      const feeCards = Array.isArray(section.data.feeCards) ? section.data.feeCards.filter((card): card is { year: string; tag?: string; rows: Array<{ label: string; value: string }>; total?: string; highlight?: boolean } => typeof card === "object" && card !== null && typeof (card as { year?: unknown }).year === "string" && Array.isArray((card as { rows?: unknown }).rows)) : [];
      if (feeCards.length) overrideProps.cards = feeCards;
      const feeRows = Array.isArray(section.data.feeRows)
        ? section.data.feeRows.filter((item): item is { label: string; value: string } => typeof item === "object" && item !== null && !Array.isArray(item) && typeof (item as { label?: unknown }).label === "string" && typeof (item as { value?: unknown }).value === "string")
        : [];
      const currency = String(section.data.currency ?? "").trim();
      const formatAmount = (value: string) => currency && !value.toLowerCase().includes(currency.toLowerCase()) ? `${value} ${currency}`.trim() : value;
      const total = String(section.data.feeTotal ?? "");
      if (!feeCards.length) {
        const groups = new Map<string, Array<{ label: string; value: string }>>();
        const grouped = feeRows.length > 0 && feeRows.every((item) => /^.+:\s*.+$/.test(item.label));
        if (grouped) {
          for (const item of feeRows) {
            const separator = item.label.indexOf(":");
            const year = item.label.slice(0, separator).trim();
            const label = item.label.slice(separator + 1).trim();
            groups.set(year, [...(groups.get(year) ?? []), { label, value: item.value }]);
          }
          overrideProps.cards = [...groups.entries()].map(([year, rows], index) => ({ year, rows, ...(index === 0 && total ? { total: formatAmount(total) } : {}), highlight: index === 0 }));
          overrideProps.approxLabel = String(section.data.approxLabel ?? "");
          overrideProps.approxTotal = String(section.data.approxTotal ?? "");
        } else {
          if (feeRows.length) overrideProps.cards = [{ year: "Fee Breakdown", rows: feeRows.map((item) => ({ label: item.label, value: formatAmount(item.value) })), total: formatAmount(total), highlight: true }];
          overrideProps.approxLabel = total ? "Estimated Total" : "";
          overrideProps.approxTotal = total ? formatAmount(total) : "";
          if (!section.data.titleBlue) overrideProps.titleBlue = `${name} Fees`;
        }
      }
    }
    if (clearDefaults && "titleBlue" in (UNIVERSITY_SECTIONS[type]?.defaults ?? {}) && !overrideProps.titleBlue) overrideProps.titleBlue = name;
    return buildSectionProps(type, name, overrideProps, clearDefaults);
  }

  let content: ReactNode = null;
  if (def) {
    content = <def.Component {...propsFor(section.type)} />;
  } else if (section.type === "testimonials") {
    const testimonials = Array.isArray(section.data.testimonials) ? section.data.testimonials as Array<{ name: string; role: string; quote: string; image: string; rating?: number }> : [];
    content = <StudentTestimonials testimonials={testimonials} heading={textOf(section.data.heading) || undefined} subtitle={textOf(section.data.subtitle) || undefined} />;
  } else if (section.type === "hero") {
    content = null;
  } else if (section.type === "faq") {
    const faqs = Array.isArray(section.data.faqs) ? section.data.faqs.filter((item): item is { question: string; answer: string } => typeof item === "object" && item !== null && typeof (item as { question?: unknown }).question === "string" && typeof (item as { answer?: unknown }).answer === "string") : [];
    const faqHeading = textOf(section.data.heading) || undefined;
    content = faqs.length ? <Faq items={faqs} heading={faqHeading} /> : clearDefaults ? null : <Faq heading={faqHeading} />;
  } else if (section.type === "image-gallery") {
    const galleryImages = Array.isArray(section.data.galleryImages) ? section.data.galleryImages.filter((item): item is { url: string; caption?: string; alt?: string } => typeof item === "object" && item !== null && Boolean(imageOf((item as { url?: unknown }).url))) : [];
    content = <section className="bg-white px-5 py-12 sm:px-8 lg:px-16"><div className="mx-auto max-w-6xl"><h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">{String(section.data.heading || section.label)}</h2><div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{galleryImages.map((image, index) => <figure key={`${image.url}-${index}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><OptionalImage src={imageOf(image.url)} alt={image.alt || image.caption || "University photo"} width={900} height={600} unoptimized className="h-56 w-full object-cover" />{image.caption && <figcaption className="p-3 text-sm text-slate-600">{image.caption}</figcaption>}</figure>)}</div>{galleryImages.length === 0 && <p className="mt-4 text-sm text-slate-500">Choose images to show the gallery preview.</p>}</div></section>;
  } else if (section.type === "free-counselling") {
    content = <EventContactForm />;
  } else {
    // "content" / unknown -> generic text block
    content = (
      <section className="border-b border-slate-100 bg-white px-4 py-10 sm:px-8 lg:px-25">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-green">
          {section.label}
        </p>
        <h2 className="mt-2 text-xl font-semibold text-[#14213d] lg:text-2xl">
          {String(section.data.heading || "Section heading")}
        </h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-500">
          {String(section.data.body || "Section content preview.")}
        </p>
      </section>
    );
  }

  return (
    <div id={universitySectionTarget(section.id)} key={section.id} className={SECTION_SCROLL_CLASS}>
      {/* The first visible instance of a type keeps the type anchor (#admission-process, …) that existing links use. */}
      {legacyAnchor && anchor && <span id={anchor} aria-hidden="true" className={`block ${SECTION_SCROLL_CLASS}`} />}
      <SectionErrorBoundary sectionName={section.label} resetKey={section} fallback={editor ? (error) => <EditorPlaceholder state="error" label={section.label} detail={error.message} /> : undefined}>{content}</SectionErrorBoundary>
    </div>
  );
});

/* ---------- hero ---------- */
type HeroFallback = { description: string; heroImage: string; heroButtonText: string; heroButtonUrl: string; heroLanguages: string; heroCurrency: string };

/** Hero banner + sticky sub-nav (+ the university description when the hero does not already show it). */
const HeroBlock = memo(function HeroBlock({ section, name, fallback, navOptions }: { section: Section; name: string; fallback: HeroFallback; navOptions: UnivOption[] }) {
  const description = fallback.description;
  const subtitle = textOf(section.data.subtitle) || textOf(section.data.body) || description ||
    `Enroll at ${name} with expert guidance, ensuring a smooth application process.`;
  const rating = textOf(section.data.rating);
  // A fragment, not a wrapper: the sub-nav must stay a direct child of the page column to remain sticky for the whole page.
  return <><div id="top"><RussiaBanner
    backgroundImage={imageOf(section.data.imageUrl) ?? (fallback.heroImage || undefined)}
    sectionLabel={textOf(section.data.sectionLabel) || `${name} hero banner`}
    title={textOf(section.data.title) || textOf(section.data.heading) || name}
    subtitle={subtitle}
    consultationLabel={textOf(section.data.buttonText) || fallback.heroButtonText || "Apply Now"}
    consultationHref={textOf(section.data.buttonUrl) || fallback.heroButtonUrl || "/contact-us"}
    // Empty = not shown (the banner's built-in rating, language and currency are not this university's facts).
    languages={textOf(section.data.languages) || fallback.heroLanguages || ""}
    currency={textOf(section.data.currency) || fallback.heroCurrency || ""}
    rating={rating}
    ratingLabel={textOf(section.data.ratingLabel) || (rating ? `Rating: ${rating} out of 5 stars` : "")}
  /></div>
    {/* The university description appears once: it is shown here only when the hero subtitle does not already use it. */}
    {description && description !== subtitle && <section className="mx-auto w-full max-w-6xl px-5 py-8 text-base leading-8 text-slate-600 sm:px-8">{description}</section>}
    <UnivNav options={navOptions} universityName={name} /></>;
}, (previous, next) => previous.section === next.section && previous.name === next.name &&
  JSON.stringify(previous.fallback) === JSON.stringify(next.fallback) && JSON.stringify(previous.navOptions) === JSON.stringify(next.navOptions));

/* ---------- editor-only chrome (never rendered in public mode) ---------- */
type PlaceholderState = Exclude<SectionDisplayState, "content"> | "error";
const PLACEHOLDER_TEXT: Record<PlaceholderState, { tag: string; text: string; tone: string }> = {
  hidden: { tag: "Hidden · editor only", text: "Not shown to visitors. Click to edit it or show it again.", tone: "border-slate-300 bg-[repeating-linear-gradient(135deg,#f8fafc_0_12px,#f1f5f9_12px_24px)] text-slate-600" },
  empty: { tag: "Empty · editor only", text: "Component has no content yet. Click to edit.", tone: "border-emerald-300 bg-emerald-50/70 text-emerald-950" },
  error: { tag: "Could not display · editor only", text: "This component has data the page cannot render (for example an unusable image). Visitors do not see it until it is fixed. Click to edit.", tone: "border-rose-300 bg-rose-50 text-rose-950" },
};
const EditorPlaceholder = memo(function EditorPlaceholder({ state, label, detail }: { state: PlaceholderState; label: string; detail?: string }) {
  const copy = PLACEHOLDER_TEXT[state];
  return <div data-editor-placeholder={state} className={`mx-4 my-4 flex min-h-44 flex-col items-center justify-center rounded-2xl border-[3px] border-dashed px-6 py-10 text-center sm:mx-8 ${copy.tone}`}>
    <p className="text-sm font-bold uppercase tracking-[.14em]">{copy.tag}</p>
    <p className="mt-2 text-2xl font-bold">{label}</p>
    <p className="mt-1.5 max-w-3xl text-lg">{copy.text}</p>
    {detail && <p className="mt-2 max-w-3xl break-words font-mono text-sm opacity-80">{detail.slice(0, 240)}</p>}
  </div>;
});

function SectionFrame({ id, label, state, selected, onSelect, children }: { id: string; label: string; state: SectionDisplayState; selected: boolean; onSelect?: (id: string) => void; children: ReactNode }) {
  return <div
    data-section-id={id}
    data-section-state={state}
    data-selected={selected || undefined}
    className={`group/frame relative scroll-mt-3 ${selected ? "z-[1] outline outline-[3px] -outline-offset-[3px] outline-emerald-500" : "hover:outline hover:outline-2 hover:-outline-offset-2 hover:outline-emerald-300"}`}
    // In the editor a click selects the component; links and forms inside the real design do not navigate or submit.
    onClickCapture={(event) => {
      if (event.target instanceof Element && event.target.closest("a[href], button[type=submit], input[type=submit]")) event.preventDefault();
      onSelect?.(id);
    }}
  >
    <button type="button" aria-label={`Edit ${label}`} aria-pressed={selected} onClick={() => onSelect?.(id)}
      className={`absolute left-3 top-3 z-30 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-base font-semibold text-white shadow-md transition focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${selected ? "opacity-100" : "opacity-0 group-hover/frame:opacity-100"}`}>
      {label}
    </button>
    {children}
  </div>;
}

/* ---------- inherited pages (see components/universities/inheritedContent.ts) ---------- */
/** Sample-only components that are left out on an inherited page because they hold nothing but the sample university's content. */
function isSuppressedSample(original: Section, shown: Section): boolean {
  return SAMPLE_ONLY_SECTION_TYPES.has(original.type) && original !== shown;
}

function displayState(section: Section, clearDefaults: boolean, universityName: string): SectionDisplayState {
  const noDefaultTypes = isSampleUniversityName(universityName) ? PLACEHOLDER_ONLY_TYPES : new Set([...SAMPLE_ONLY_SECTION_TYPES, ...PLACEHOLDER_ONLY_TYPES]);
  const state = sectionDisplayState(section, clearDefaults, noDefaultTypes);
  // A testimonials heading without testimonials shows nothing to visitors.
  if (state === "content" && section.type === "testimonials" && !(Array.isArray(section.data.testimonials) && section.data.testimonials.length)) return "empty";
  return state;
}

/**
 * How a university page component appears ("content" / "empty" / "hidden"); shared by this renderer
 * and the builder's component list and counts. Components without usable defaults are empty until
 * they have content: testimonials (the shipped quotes are placeholders) everywhere, and for any
 * university other than the sample one the components whose defaults are that university's facts
 * (on inherited pages also when they still hold only the stored sample content).
 */
export function universitySectionState(section: Section, clearDefaults: boolean, universityName: string, universityId?: string | null): SectionDisplayState {
  return displayState(clearDefaults ? section : inheritedSectionForDisplay(section, universityName, undefined, universityId), clearDefaults, universityName);
}

/* ---------- whole page ---------- */
export default function UnivLayoutPreview({ selected, sections: storedSections, clearDefaults = false, mode = "public", selectedId = null, onSelect }: UnivLayoutPreviewProps) {
  const name = selected.title || slugToUniversityName(selected.slug);
  const editor = mode === "editor";
  // Inherited pages: the stored sample university's content is not shown (see inheritedSectionForDisplay).
  const sections = useMemo(() => clearDefaults ? storedSections : storedSections.map((section) => inheritedSectionForDisplay(section, name, selected.slug, selected.id)), [storedSections, clearDefaults, name, selected.slug, selected.id]);
  const states = sections.map((section) => displayState(section, clearDefaults, name));
  /** What visitors see: visible components with content (pages on the original designs keep every visible one). */
  const shown = sections.filter((_, index) => states[index] === "content");
  const hero = shown.find((section) => section.type === "hero");
  const fallback: HeroFallback = {
    description: textOf(selected.data.description), heroImage: textOf(selected.data.heroImage),
    heroButtonText: textOf(selected.data.heroButtonText), heroButtonUrl: textOf(selected.data.heroButtonUrl),
    heroLanguages: textOf(selected.data.heroLanguages), heroCurrency: textOf(selected.data.heroCurrency),
  };

  // sticky sub-nav mirrors the live page but only lists the components visitors can see
  // Each link targets its own component instance by the persistent section id, so duplicated types, renamed
  // labels and reordered components all resolve to the right section.
  const navOptions: UnivOption[] = shown.filter((section) => section.type !== "hero").map((section, i) => ({
    id: i + 1,
    name: section.label,
    href: `#${universitySectionTarget(section.id)}`,
  }));
  // The first visible instance of each type also carries the legacy type anchor (one element per id).
  const legacyAnchorOwners = new Set<string>();
  const anchorsTaken = new Set<string>();
  for (const section of shown) {
    const anchor = getSectionOption(section.type)?.anchor;
    if (anchor && !anchorsTaken.has(anchor)) { anchorsTaken.add(anchor); legacyAnchorOwners.add(section.id); }
  }

  const render = (section: Section) => section.type === "hero"
    ? <SectionErrorBoundary key={section.id} sectionName={section.label} resetKey={section} fallback={editor ? (error) => <EditorPlaceholder state="error" label={section.label || "Hero"} detail={error.message} /> : undefined}>
      <HeroBlock section={section} name={name} fallback={fallback} navOptions={navOptions} />
    </SectionErrorBoundary>
    : <UniversitySection key={section.id} section={section} name={name} clearDefaults={clearDefaults} editor={editor} legacyAnchor={legacyAnchorOwners.has(section.id)} />;
  const labelOf = (section: Section) => section.label || getSectionOption(section.type)?.name || section.type;

  return (
    <div className="flex flex-col @container" data-preview-mode={mode}>
      {/* Nothing for visitors to see yet: the banner is built from the university record. */}
      {shown.length === 0 && !editor && <RussiaBanner
        backgroundImage={fallback.heroImage || undefined}
        sectionLabel={String(selected.data.heroLabel ?? `${name} hero banner`)}
        title={name}
        subtitle={fallback.description || `Enroll at ${name} with expert guidance, ensuring a smooth application process.`}
        consultationLabel={fallback.heroButtonText || "Apply Now"}
        consultationHref={fallback.heroButtonUrl || "/contact-us"}
        languages={fallback.heroLanguages || ""}
        currency={fallback.heroCurrency || ""}
        rating=""
        ratingLabel=""
      />}

      {editor
        ? sections.map((section, index) => {
          const state = states[index];
          return <SectionFrame key={section.id} id={section.id} label={labelOf(section)} state={state} selected={selectedId === section.id} onSelect={onSelect}>
            {state === "content" ? render(section) : <EditorPlaceholder state={state} label={labelOf(section)} detail={state === "empty" && isSuppressedSample(storedSections[index], section) ? "Holds only the sample university's content, so visitors do not see it. Enter this university's details to show it." : undefined} />}
          </SectionFrame>;
        })
        : shown.map(render)}

      {!hero && shown.length > 0 && <UnivNav options={navOptions} universityName={name} />}

      {editor && sections.length === 0 && (
        <p className="border-t border-slate-100 bg-white p-8 text-center text-sm text-slate-400">
          Add components to preview the page layout.
        </p>
      )}
    </div>
  );
}
