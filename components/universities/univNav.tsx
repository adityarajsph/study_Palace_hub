"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import ErrorPopup from "@/components/ui/ErrorPopup";
import EventContactForm from "@/components/images/EventContactForm";

import UniversityOverview, { DEFAULT_CONTENT as OVERVIEW_DEFAULTS } from "./overview";
import AccreditationSection, { DEFAULT_CONTENT as ACCREDITATION_DEFAULTS } from "./accreditation";
import EligibilitySection, { DEFAULT_CONTENT as ELIGIBILITY_DEFAULTS } from "./eligibility";
import FmgeClassesSection, { DEFAULT_CONTENT as FMGE_DEFAULTS } from "./fmgeClasses";
import WhyChooseUsSection, { DEFAULT_CONTENT as WHY_CHOOSE_US_DEFAULTS } from "./whyChooseUs";
import DurationSection, { DEFAULT_CONTENT as DURATION_DEFAULTS } from "./duration";
import AdmissionProcessSection, { DEFAULT_CONTENT as ADMISSION_DEFAULTS } from "./admissionProcess";
import DocumentsSection, { DEFAULT_CONTENT as DOCUMENTS_DEFAULTS } from "./documents";
import BenefitsSection, { DEFAULT_CONTENT as BENEFITS_DEFAULTS } from "./benefits";
import FeeStructureSection, { DEFAULT_CONTENT as FEES_DEFAULTS } from "./feesStructure";
import FacultySection, { DEFAULT_CONTENT as FACULTY_DEFAULTS } from "./faculty";
import HostelFacilitiesSection, { DEFAULT_CONTENT as HOSTEL_DEFAULTS } from "./hostelFacilities";
import EventsSection, { DEFAULT_CONTENT as EVENTS_DEFAULTS } from "./events";
import { universityDefaults } from "./universityName";

type UnivOption = {
    id: number;
    name: string;
    href: string;
    component?: ReactNode;
};

export type { UnivOption };

/**
 * Scroll offset for every university section target (clicked sub-nav links and #hash loads alike): clears the
 * floating site Navbar (clamp height + its 0.5rem top margin) and this sticky sub-nav (~44px) so headings are not
 * hidden. Used by the CMS preview and the public record page; keep the literal class name for Tailwind.
 */
export const SECTION_SCROLL_CLASS = "scroll-mt-[calc(clamp(64px,5.21vw,100px)_+_4rem)]";

/**
 * Build the sub-nav `options` for a university.
 *
 * `universityName` (when given) adapts every section's DEFAULT_CONTENT through
 * `universityDefaults`: the sample university's name is swapped and its own facts
 * (founding year, fees, faculties, accreditation claims, city) are left out, so the
 * SAME sections never show another university's facts on `/universities/[slug]`.
 * Call it without an argument to fall back to the default sample content
 * (e.g. when previewing outside the university route).
 */
export function getOptions(universityName?: string): UnivOption[] {
    const overview = universityDefaults("overview", OVERVIEW_DEFAULTS, universityName);
    const accreditation = universityDefaults("accreditation", ACCREDITATION_DEFAULTS, universityName);
    const eligibility = universityDefaults("eligibility", ELIGIBILITY_DEFAULTS, universityName);
    const fmge = universityDefaults("fmge-classes", FMGE_DEFAULTS, universityName);
    const whyChooseUs = universityDefaults("why-choose-us", WHY_CHOOSE_US_DEFAULTS, universityName);
    const duration = universityDefaults("mbbs-duration", DURATION_DEFAULTS, universityName);
    // anchorId: "" — sections.tsx's wrapper <div id="mbbs-duration"> already
    // provides the anchor; keeping the section's own id would create a duplicate.
    const durationProps = { ...duration, anchorId: "" };
    const admissionProcess = universityDefaults("admission-process", ADMISSION_DEFAULTS, universityName);
    const documents = universityDefaults("documents", DOCUMENTS_DEFAULTS, universityName);
    const benefits = universityDefaults("benefits", BENEFITS_DEFAULTS, universityName);

    // Fee heading: "<Name> Medical University Fee 2026" would read awkwardly for
    // other universities, so compose it explicitly from the name instead.
    const feesBase = universityDefaults("fees-structure", FEES_DEFAULTS, universityName);
    const fees = universityName
        ? { ...feesBase, titleGreen: universityName, titleBlue: "Fee 2026" }
        : feesBase;
    const faculty = universityDefaults("faculty", FACULTY_DEFAULTS, universityName);
    const hostel = universityDefaults("hostel-facilities", HOSTEL_DEFAULTS, universityName);
    const events = universityDefaults("events", EVENTS_DEFAULTS, universityName);

    return [
        { id: 1, name: "Overview", href: "#overview", component: <UniversityOverview {...overview} /> },
        { id: 2, name: "Accreditation", href: "#accreditation", component: <AccreditationSection {...accreditation} /> },
        { id: 3, name: "FMGE Classes", href: "#fmge-classes", component: <FmgeClassesSection {...fmge} /> },
        { id: 4, name: "Why Choose Us", href: "#why-choose-us", component: <WhyChooseUsSection {...whyChooseUs} /> },
        { id: 5, name: "Eligibility", href: "#eligibility", component: <EligibilitySection {...eligibility} /> },
        { id: 6, name: "MBBS Duration", href: "#mbbs-duration", component: <DurationSection {...durationProps} /> },
        { id: 7, name: "Admission Process", href: "#admission-process", component: <AdmissionProcessSection {...admissionProcess} /> },
        { id: 8, name: "Documents", href: "#documents", component: <DocumentsSection {...documents} /> },
        { id: 9, name: "Benefits", href: "#benefits", component: <BenefitsSection {...benefits} /> },
        { id: 10, name: "Fee Structure", href: "#fees-structure", component: <FeeStructureSection {...fees} /> },
        { id: 11, name: "Faculty", href: "#faculty", component: <FacultySection {...faculty} /> },
        { id: 12, name: "Hostel & Facilities", href: "#hostel-facilities", component: <HostelFacilitiesSection {...hostel} /> },
        { id: 13, name: "Events", href: "#events", component: <EventsSection {...events} /> },
        { id: 14, name: "Free Counselling", href: "#free-counselling", component: <EventContactForm /> },
    ];
}

export default function UnivNav({
  universityName,
  options: givenOptions,
}: {
  universityName?: string;
  /** Optional custom options (e.g. the CMS preview lists only the chosen sections). Falls back to getOptions(). */
  options?: UnivOption[];
}) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const options = givenOptions ?? getOptions(universityName);

  return (
    <>
      {errorMessage && (
        <ErrorPopup
          key={errorMessage}
          message={errorMessage}
          onClose={() => setErrorMessage(null)}
        />
      )}

      <nav
        className="sticky z-40 w-full bg-black"
        style={{
          top: "calc(clamp(64px, 5.21vw, 100px) + 0.5rem)",
        }}
      >
        <ul className="flex min-h-11 items-stretch overflow-x-auto overscroll-x-contain
          text-xs font-medium text-gray-100 scrollbar-none [&::-webkit-scrollbar]:hidden
          lg:grid lg:min-h-10 lg:grid-flow-col lg:auto-cols-fr 
          lg:items-center lg:overflow-visible lg:text-[8px]">

          {options.map((option, index) => (
            <li
              key={option.id}
              className={`h-auto shrink-0 text-center lg:h-full lg:shrink ${
                index !== 0 ? "border-l-2 border-gray-700" : ""
              }`}
            >
              <a
                href={option.href}
                onClick={(event) => {
                  // Scroll to the rendered section (public page or preview canvas). The error appears only when the
                  // target really is missing; a link that carries its component falls back to the plain anchor.
                  const target = option.href.startsWith("#") ? document.getElementById(option.href.slice(1)) : null;
                  if (!target) {
                    if (option.component) return;
                    event.preventDefault();
                    setErrorMessage(`${option.name} section is not available yet.`);
                    return;
                  }
                  event.preventDefault();
                  // Clearance comes from SECTION_SCROLL_CLASS on the target (also honoured by #hash loads).
                  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                  target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
                }}
                className="flex h-full items-center justify-center whitespace-nowrap
                  px-4 py-3 text-center transition-colors hover:text-white
                  lg:whitespace-normal lg:px-1 lg:py-1 lg:wrap-break-words"
              >
                {option.name}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
