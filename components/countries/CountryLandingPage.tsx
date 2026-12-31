/**
 * CMS-edited country landing page. Renders the ORIGINAL country components
 * (components/countries/mbbs-russia/*, EventContactForm, MBBSAbroadHero, Faq) in the original order
 * used by /countries/[slug]. Every prop is passed explicitly, so a component never falls back to
 * its built-in Russia copy or Russia imagery on another country's page.
 * Public mode skips hidden components and components without content; editor mode shows them as
 * editor-only placeholders and makes each component selectable.
 */
import { Fragment, type ReactNode } from "react";
import RussiaBanner from "@/components/countries/mbbs-russia/RussiaBanner";
import CountryIntro from "@/components/countries/mbbs-russia/CountryIntro";
import WhyRussia from "@/components/countries/mbbs-russia/WhyRussia";
import EligibilitySection from "@/components/countries/mbbs-russia/EligibilitySection";
import SSMUDurations from "@/components/countries/mbbs-russia/ssmuDurations";
import StepsSSMU from "@/components/countries/mbbs-russia/stepsSSMU";
import AdmissionProcess from "@/components/countries/mbbs-russia/stepSection";
import AboutRussia from "@/components/countries/mbbs-russia/AboutRussia";
import EventContactForm from "@/components/images/EventContactForm";
import MBBSAbroadHero from "@/components/homepage/MBBSAbroadHero";
import Faq from "@/components/ui/Faq";
import { renderMarkup } from "@/components/countries/countryMarkup";
import { COUNTRY_PAGE_SECTIONS, countrySectionHasContent, type CountryPageContent, type CountryPageSectionKey } from "@/lib/cms/country-page-schema";

/** Neutral images used when a page has not chosen its own (never another country's photo or map). */
const NEUTRAL_INTRO_IMAGE = "/home/blog-graduation.jpg";
const NEUTRAL_MAP_IMAGE = "/home/worldmap.png";
const INTRO_STRONG = { fontWeight: 700, color: "#485f84" } as const;

function renderSection(key: CountryPageSectionKey, content: CountryPageContent, countryName: string): ReactNode {
  switch (key) {
    case "hero": {
      const hero = content.hero;
      return <RussiaBanner sectionLabel={`${hero.title || countryName} hero banner`} title={hero.title} subtitle={hero.subtitle} languages={hero.languages} currency={hero.currency} backgroundImage={hero.imageUrl || undefined} />;
    }
    case "intro": {
      const intro = content.intro;
      return <CountryIntro heading={intro.heading} intro="" paragraphs={intro.paragraphs.map((paragraph, index) => <Fragment key={index}>{renderMarkup(paragraph, { strongStyle: INTRO_STRONG })}</Fragment>)} imageSrc={intro.imageUrl || NEUTRAL_INTRO_IMAGE} imageAlt={intro.imageAlt || `Study MBBS in ${countryName}`} />;
    }
    case "why": {
      const why = content.why;
      return <WhyRussia heading={why.heading} points={why.points.map((point, index) => <Fragment key={index}>{renderMarkup(point, { strongClassName: "font-bold text-white" })}</Fragment>)} exams={why.exams} additionalLabel={why.additionalLabel} benefits={why.benefits} outro={why.outro ? renderMarkup(why.outro) : null} mapImage={why.mapImage || NEUTRAL_MAP_IMAGE} mapAlt={why.mapAlt || `${countryName} map`} />;
    }
    case "eligibility":
      return <EligibilitySection heading={content.eligibility.heading} cards={content.eligibility.cards.map((card) => ({ number: card.number, title: card.title, description: renderMarkup(card.description) }))} />;
    case "durations":
      return <SSMUDurations university={content.durations.university} totalYears={content.durations.totalYears ?? content.durations.stages.reduce((sum, stage) => sum + stage.years, 0)} stages={content.durations.stages} />;
    case "documents":
      return <StepsSSMU heading={content.documents.heading} intro={content.documents.intro} images={content.documents.images} documents={content.documents.items.map((item) => ({ label: item.label, ...(item.tone === "red" ? { tone: "red" as const } : {}), ...(item.wide ? { wide: true } : {}) }))} />;
    case "admission":
      return <AdmissionProcess heading={content.admission.heading} image={content.admission.imageUrl} steps={content.admission.steps.map((step) => ({ number: step.number, title: step.title, description: renderMarkup(step.description) }))} />;
    case "counselling":
      return <EventContactForm />;
    case "mbbsAbroad":
      return <MBBSAbroadHero />;
    case "about":
      return <AboutRussia heading={content.about.heading} subtitle={content.about.subtitle} backgroundImage={content.about.imageUrl || undefined} paragraphs={content.about.paragraphs.map((paragraph, index) => <Fragment key={index}>{renderMarkup(paragraph)}</Fragment>)} facts={content.about.facts.map((fact, index) => ({ id: index + 1, label: fact.label, value: fact.value, ...(fact.wide ? { wide: true } : {}) }))} />;
    case "faq":
      return <Faq heading={content.faq.heading || undefined} items={content.faq.items.filter((item) => item.question.trim())} />;
  }
}

type Props = {
  content: CountryPageContent;
  countryName: string;
  mode?: "public" | "editor";
  selected?: CountryPageSectionKey | null;
  onSelect?: (key: CountryPageSectionKey) => void;
  /** Public only: the country's published-university directory, rendered right after the admission section (the
   * same place as in the built-in Russia/Kyrgyzstan layout). Not an editable section; never shown in the editor. */
  universities?: ReactNode;
};

export default function CountryLandingPage({ content, countryName, mode = "public", selected = null, onSelect, universities = null }: Props) {
  const editor = mode === "editor";
  return (
    <div className="flex flex-col @container" data-country-page={mode}>
      {COUNTRY_PAGE_SECTIONS.map(({ key, name }) => {
        const visible = content[key].visible;
        const hasContent = countrySectionHasContent(key, content);
        if (!editor) {
          const section = visible && hasContent ? <div data-country-section={key}>{renderSection(key, content, countryName)}</div> : null;
          return key === "admission" ? <Fragment key={key}>{section}{universities}</Fragment> : section && <Fragment key={key}>{section}</Fragment>;
        }
        const state = !visible ? "hidden" : hasContent ? "content" : "empty";
        return <div key={key} data-country-section={key} data-section-state={state}
          className={`group/frame relative scroll-mt-3 ${selected === key ? "z-[1] outline outline-[3px] -outline-offset-[3px] outline-emerald-500" : "hover:outline hover:outline-2 hover:-outline-offset-2 hover:outline-emerald-300"}`}
          onClickCapture={(event) => { if (event.target instanceof Element && event.target.closest("a[href], button[type=submit], input[type=submit]")) event.preventDefault(); onSelect?.(key); }}>
          <button type="button" aria-label={`Edit ${name}`} aria-pressed={selected === key} onClick={() => onSelect?.(key)}
            className={`absolute left-3 top-3 z-30 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-base font-semibold text-white shadow-md focus-visible:opacity-100 ${selected === key ? "opacity-100" : "opacity-0 group-hover/frame:opacity-100"}`}>{name}</button>
          {state === "content" ? renderSection(key, content, countryName) : <div data-editor-placeholder={state} className={`mx-4 my-4 flex min-h-44 flex-col items-center justify-center rounded-2xl border-[3px] border-dashed px-6 py-10 text-center sm:mx-8 ${state === "hidden" ? "border-slate-300 bg-slate-50 text-slate-600" : "border-emerald-300 bg-emerald-50/70 text-emerald-950"}`}>
            <p className="text-sm font-bold uppercase tracking-[.14em]">{state === "hidden" ? "Hidden · editor only" : "Empty · editor only"}</p>
            <p className="mt-2 text-2xl font-bold">{name}</p>
            <p className="mt-1.5 text-lg">{state === "hidden" ? "Not shown to visitors. Click to edit it or show it again." : "Component has no content yet. Click to edit."}</p>
          </div>}
        </div>;
      })}
    </div>
  );
}
