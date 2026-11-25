/** Country entry renderer shared by the public page and the admin preview. */
import type { ReactNode } from "react";
import RussiaBanner from "@/components/countries/mbbs-russia/RussiaBanner";
import CountryIntro from "@/components/countries/mbbs-russia/CountryIntro";
import WhyRussia from "@/components/countries/mbbs-russia/WhyRussia";
import EligibilitySection from "@/components/countries/mbbs-russia/EligibilitySection";
import StepsSSMU from "@/components/countries/mbbs-russia/stepsSSMU";
import AdmissionProcess from "@/components/countries/mbbs-russia/stepSection";
import AboutRussia from "@/components/countries/mbbs-russia/AboutRussia";
import EventContactForm from "@/components/images/EventContactForm";
import Faq from "@/components/ui/Faq";
import type { Entry, Section } from "@/types/types";

type Props = { entry: Pick<Entry, "title" | "data">; sections: Section[] };
const text = (value: unknown): string => typeof value === "string" ? value : "";
const lines = (value: unknown): string[] => text(value).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

function renderSection(section: Section, featuredImage: string): ReactNode {
  const heading = text(section.data.heading) || section.label;
  const body = lines(section.data.body);
  switch (section.type) {
    case "country-intro":
      return <CountryIntro heading={heading} intro="" paragraphs={body} imageSrc={featuredImage || "/home/blog-graduation.jpg"} imageAlt={`${heading} featured image`} />;
    case "why-russia":
      return <WhyRussia heading={heading} points={body} exams={[]} benefits={[]} additionalLabel="" outro="" mapImage="/home/worldmap.png" mapAlt="World map" />;
    case "country-eligibility":
      return <EligibilitySection heading={heading} cards={body.map((description, i) => ({ number: String(i + 1).padStart(2, "0"), title: `Requirement ${i + 1}`, description }))} />;
    case "country-documents":
      return <StepsSSMU heading={heading} intro={body} documents={[]} />;
    case "country-admission-process":
      return <AdmissionProcess heading={heading} steps={body.map((description, i) => ({ number: String(i + 1).padStart(2, "0"), title: `Step ${i + 1}`, description }))} />;
    case "about-country":
      return <AboutRussia heading={heading} paragraphs={body} facts={[]} />;
    default:
      return (
        <section className="border-b border-slate-100 bg-white px-4 py-10 sm:px-8 lg:px-25">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-green">{section.label}</p>
          <h2 className="mt-2 text-xl font-semibold text-[#14213d] lg:text-2xl">{heading}</h2>
          {body.map((paragraph, index) => <p key={index} className="mt-3 max-w-4xl whitespace-pre-wrap text-sm leading-7 text-slate-600">{paragraph}</p>)}
        </section>
      );
  }
}

export default function CountryEntryPage({ entry, sections }: Props) {
  const title = entry.title || "Your page title";
  return (
    <div className="flex flex-col @container">
      <RussiaBanner
        sectionLabel={`${title} hero banner`}
        title={title}
        subtitle={text(entry.data.description) || `Explore studying MBBS in ${title} with expert guidance from Study Palace Hub.`}
        languages={text(entry.data.heroLanguages) || "—"}
        currency={text(entry.data.heroCurrency) || "—"}
      />
      {text(entry.data.overview).trim() && (
        <section className="border-b border-slate-100 bg-white px-5 py-10 sm:px-8 lg:px-25 lg:py-14">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-green">Country overview</p>
          <p className="mt-3 max-w-4xl whitespace-pre-wrap text-sm leading-7 text-slate-600">{text(entry.data.overview)}</p>
        </section>
      )}
      {sections.filter((section) => section.visible).map((section) => <div key={section.id}>{renderSection(section, text(entry.data.heroImage))}</div>)}
      <EventContactForm />
      <Faq />
    </div>
  );
}
