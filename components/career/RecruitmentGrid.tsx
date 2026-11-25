"use client";

/**
 * RecruitmentGrid — Career page section 4
 *
 * Behavior:
 *  - Cards start with light blue tint bg
 *  - On hover: card fades to solid blue, button fades gradient -> white
 *  - Subtle 3D tilt follows the mouse (mouse only, not touch)
 *  - Mobile: first 3 cards visible, rest shown on "View All Recruitment" click
 */

import { useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";

// ── Job data ──────────────────────────────────────────────────────────────────
/**
 * One job opening (CMS row). Backward compatible with legacy title/subRole/body.
 * New structured fields: experience, location, employmentType, workMode, vacancies, salary,
 * qualification, requirements, responsibilities, joiningWithin, postingDate, applicationDeadline,
 * hiringStatus. Empty optional fields are hidden from the public card.
 */
export type JobItem = {
  // Legacy fields (preserved for backward compatibility)
  title: string;
  subRole?: string;
  body?: string;

  // Structured fields (new)
  experience?: string;
  location?: string;
  employmentType?: string;
  workMode?: string;
  vacancies?: number;
  salary_type?: string;
  salary_min?: number;
  salary_max?: number;
  salary_currency?: string;
  salary_period?: string;
  salary?: {
    type?: string;
    min?: number;
    max?: number;
    currency?: string;
    period?: string;
  };
  qualification?: string;
  requirements?: string[];
  responsibilities?: string[];
  joiningWithin?: string;
  postingDate?: string;
  applicationDeadline?: string;
  hiringStatus?: string;

  // Existing fields
  applyHref?: string;
  archived?: boolean;
};

/** Original "Our Recruitment" content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  heading: "Our Recruitment",
  description: "Explore our current openings and start your journey with us today!",
  jobs: [
    {
      title: "Accountant",
      body: "As a Financial Analyst at Study Palace Hub, you will analyze financial data, prepare reports, and provide insights to support our company's financial planning and decision-making.",
      subRole: "",
      applyHref: "",
      archived: false,
    },
    {
      title: "Human Resource",
      body: "As a Recruitment Manager at Study Palace Hub, you will lead our recruitment efforts, develop and implement recruitment strategies, and ensure we attract and hire top talent to support our mission.",
      subRole: "",
      applyHref: "",
      archived: false,
    },
    {
      title: "Open Marketing Vacancies",
      body: "As a Digital Marketing Specialist at Study Palace Hub, you will develop and execute digital marketing campaigns, promote our brand, attract students, and drive engagement across online channels.",
      subRole: "",
      applyHref: "",
      archived: false,
    },
    {
      title: "Data Entry",
      body: "As an Admission Counselor at Study Palace Hub, you will guide prospective students through the admission process, provide information about our programs, and assist them in making informed decisions about their education.",
      subRole: "",
      applyHref: "",
      archived: false,
    },
    {
      title: "Social Media",
      body: "As a Social Media Manager at Study Palace Hub, you will manage our social media presence, create engaging content, and interact with our online community to build brand awareness and foster meaningful connections.",
      subRole: "",
      applyHref: "",
      archived: false,
    },
    {
      title: "Open Counselor Vacancies",
      body: "At Study Palace Hub, you will provide assistance and resources to students, address their concerns, and ensure they have a positive and successful learning.",
      subRole: "Receptionist cum Academic Counsellor",
      applyHref: "",
      archived: false,
    },
    {
      title: "Graphic Designer",
      body: "As a Creative Designer at Study Palace Hub, you will create visually appealing graphics and designs for our marketing materials, website, and other communication channels, ensuring a consistent and engaging brand image.",
      subRole: "",
      applyHref: "",
      archived: false,
    },
    {
      title: "Video Creator",
      body: "As a Content Writer at Study Palace Hub, you will create informative and engaging content for our website, blog, and marketing materials, showcasing our expertise and attracting prospective students.",
      subRole: "",
      applyHref: "",
      archived: false,
    },
    {
      title: "Video Editor",
      body: "As a Video Editor at Study Palace Hub, you will edit and produce high-quality videos for our marketing campaigns, social media channels, and website, capturing the essence of our brand and engaging our target audience.",
      subRole: "",
      applyHref: "",
      archived: false,
    },
  ] as JobItem[],
  applyLabel: "Apply Now",
  /** "Apply Now" had no destination; applications start with the enquiry form. Rows can set their own link; "" = non-navigating button. */
  applyHref: "/contact-us",
  viewAllLabel: "View All Recruitment",
};

type RecruitmentGridProps = {
  heading?: string;
  description?: string;
  jobs?: JobItem[];
  applyLabel?: string;
  applyHref?: string;
  viewAllLabel?: string;
};

const BRAND_GRADIENT = "linear-gradient(136.5deg, #00923F 12.704%, #3163FF 87.17%)";

// ── Arrow icon (inherits color from parent via currentColor) ──────────────────
function ArrowRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M3 8H13M13 8L9 4M13 8L9 12"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const hasDestination = (href: string | undefined): href is string => Boolean(href && href.trim() && href.trim() !== "#");

interface JobCardProps {
  job: JobItem;
  applyLabel: string;
  applyHref: string;
}

function formatSalary(job: JobItem): string {
  // Support both flat fields (new) and nested object (legacy)
  const type = job.salary_type || job.salary?.type;
  const min = job.salary_min !== undefined ? job.salary_min : job.salary?.min;
  const max = job.salary_max !== undefined ? job.salary_max : job.salary?.max;
  const currency = job.salary_currency || job.salary?.currency || "₹";
  const period = job.salary_period || job.salary?.period || "";

  if (!type) return "";

  switch (type) {
    case "Range":
      return `${currency}${min?.toLocaleString()}${max ? " - " + currency + max.toLocaleString() : ""} ${period}`.trim();
    case "Fixed":
      return `${currency}${min?.toLocaleString()} ${period}`.trim();
    case "Negotiable":
      return "Negotiable";
    case "Not Disclosed":
      return "Not Disclosed";
    default:
      return "";
  }
}

function formatDeadline(deadline?: string): { text: string; isExpired: boolean } | null {
  if (!deadline) return null;
  const d = new Date(deadline);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const isExpired = d < today;
  return {
    text: d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    isExpired,
  };
}

function JobCard({ job, applyLabel, applyHref }: JobCardProps) {
  const effectiveHref = hasDestination(job.applyHref) ? job.applyHref : applyHref;
  const isClosed = job.hiringStatus === "Closed";
  const deadline = formatDeadline(job.applicationDeadline);
  const isDeadlineExpired = deadline?.isExpired ?? false;
  const canApply = !isClosed && !isDeadlineExpired;

  const applyButtonClass =
    "group-hover:text-brand-navy relative isolate gap-2 overflow-hidden bg-white px-4 text-base text-white shadow-[0_3px_0_#006b2e] transition-[box-shadow,color,translate] duration-300 group-hover:shadow-[0_3px_0_#bacbff] active:translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed";

  const applyContent = (
    <>
      <span
        aria-hidden
        className="absolute inset-0 text-white -z-10 opacity-100 transition-opacity duration-300 group-hover:opacity-0"
        style={{ background: BRAND_GRADIENT }}
      />
      {applyLabel}
      <ArrowRight />
    </>
  );

  const cardRef = useRef<HTMLDivElement>(null);

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const card = cardRef.current;
    if (!card) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = `rotateX(${-py * 10}deg) rotateY(${px * 10}deg)`;
  };

  const onLeave = () => {
    if (cardRef.current) cardRef.current.style.transform = "";
  };

  return (
    <div
      className="group perspective-midrange hover:cursor-pointer"
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <div
        ref={cardRef}
        className={[
          "flex flex-col justify-between gap-3 p-6 sm:p-8 rounded-3xl border border-brand-sky",
          "cursor-pointer transform-3d",
          "transition-[transform,background-color,box-shadow] duration-300 ease-out",
          "bg-brand-blue/1 shadow-[0_8px_24px_rgba(0,0,0,0.08),0_3px_0_#bacbff]",
          "group-hover:bg-brand-blue group-hover:shadow-[0_20px_40px_-12px_rgba(0,40,165,0.5),0_4px_0_#0028a5]",
        ].join(" ")}
      >
        {/* Header: Title + Hiring Status Badge */}
        <div className="flex flex-col gap-2 translate-z-10">
          <div className="flex items-start justify-between gap-3">
            <h3
              className="font-bold text-lg sm:text-xl leading-tight text-[#303044] transition-colors duration-300 group-hover:text-white flex-1"
              style={{ fontFamily: "'Poppins', sans-serif" }}
            >
              {job.title}
            </h3>
            {job.hiringStatus && (
              <span
                className={`text-xs font-semibold px-2 py-1 rounded whitespace-nowrap transition-colors duration-300 ${
                  job.hiringStatus === "Hiring"
                    ? "bg-green-100 text-green-700 group-hover:bg-green-200"
                    : "bg-red-100 text-red-700 group-hover:bg-red-200"
                }`}
              >
                {job.hiringStatus}
              </span>
            )}
          </div>
        </div>

        {/* Content: Job Details */}
        <div className="flex flex-col gap-2 flex-1 translate-z-10 text-sm">
          {job.experience && (
            <div className="flex gap-2">
              <span className="text-brand-royal font-semibold group-hover:text-brand-sky transition-colors">Experience:</span>
              <span className="text-[#565661] group-hover:text-white/80 transition-colors">{job.experience}</span>
            </div>
          )}

          {job.location && (
            <div className="flex gap-2">
              <span className="text-brand-royal font-semibold group-hover:text-brand-sky transition-colors">Location:</span>
              <span className="text-[#565661] group-hover:text-white/80 transition-colors">{job.location}</span>
            </div>
          )}

          {(job.employmentType || job.workMode) && (
            <div className="flex gap-2">
              <span className="text-brand-royal font-semibold group-hover:text-brand-sky transition-colors">Type:</span>
              <span className="text-[#565661] group-hover:text-white/80 transition-colors">
                {[job.employmentType, job.workMode].filter(Boolean).join(" • ")}
              </span>
            </div>
          )}

          {job.vacancies !== undefined && job.vacancies > 0 && (
            <div className="flex gap-2">
              <span className="text-brand-royal font-semibold group-hover:text-brand-sky transition-colors">Vacancies:</span>
              <span className="text-[#565661] group-hover:text-white/80 transition-colors">{job.vacancies}</span>
            </div>
          )}

          {formatSalary(job) && (
            <div className="flex gap-2">
              <span className="text-brand-royal font-semibold group-hover:text-brand-sky transition-colors">Salary:</span>
              <span className="text-[#565661] group-hover:text-white/80 transition-colors">{formatSalary(job)}</span>
            </div>
          )}

          {job.qualification && (
            <div className="flex gap-2">
              <span className="text-brand-royal font-semibold group-hover:text-brand-sky transition-colors">Qualification:</span>
              <span className="text-[#565661] group-hover:text-white/80 transition-colors">{job.qualification}</span>
            </div>
          )}

          {job.requirements && job.requirements.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-brand-royal font-semibold group-hover:text-brand-sky transition-colors">Requirements:</span>
              <ul className="ml-4 space-y-1 text-[#565661] group-hover:text-white/80 transition-colors">
                {job.requirements.slice(0, 3).map((req, i) => (
                  <li key={i} className="list-disc">{req}</li>
                ))}
                {job.requirements.length > 3 && <li className="text-xs italic">+{job.requirements.length - 3} more</li>}
              </ul>
            </div>
          )}

          {job.responsibilities && job.responsibilities.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-brand-royal font-semibold group-hover:text-brand-sky transition-colors">Responsibilities:</span>
              <ul className="ml-4 space-y-1 text-[#565661] group-hover:text-white/80 transition-colors">
                {job.responsibilities.slice(0, 2).map((resp, i) => (
                  <li key={i} className="list-disc">{resp}</li>
                ))}
                {job.responsibilities.length > 2 && <li className="text-xs italic">+{job.responsibilities.length - 2} more</li>}
              </ul>
            </div>
          )}

          {job.joiningWithin && (
            <div className="flex gap-2">
              <span className="text-brand-royal font-semibold group-hover:text-brand-sky transition-colors">Joining:</span>
              <span className="text-[#565661] group-hover:text-white/80 transition-colors">{job.joiningWithin}</span>
            </div>
          )}

          {job.postingDate && (
            <div className="flex gap-2 text-xs">
              <span className="text-brand-royal font-semibold group-hover:text-brand-sky transition-colors">Posted:</span>
              <span className="text-[#565661] group-hover:text-white/80 transition-colors">
                {new Date(job.postingDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </span>
            </div>
          )}

          {deadline && (
            <div className={`flex gap-2 text-xs ${isDeadlineExpired ? "text-red-600" : ""}`}>
              <span className="text-brand-royal font-semibold group-hover:text-brand-sky transition-colors">Deadline:</span>
              <span className={isDeadlineExpired ? "font-semibold" : "text-[#565661] group-hover:text-white/80 transition-colors"}>
                {deadline.text}
                {isDeadlineExpired && <span className="ml-1 font-bold">(Expired)</span>}
              </span>
            </div>
          )}

          {/* Legacy body field for backward compatibility */}
                {job.body && (!job.requirements || job.requirements.length === 0) && (
            <p className="font-normal leading-relaxed text-[#565661] group-hover:text-white/80 transition-colors">
              {job.body}
            </p>
          )}
        </div>

        {/* Apply Button */}
        <div className="translate-z-16 cursor-pointer mt-2">
          {canApply && hasDestination(effectiveHref) ? (
            <ButtonLink href={effectiveHref} variant="unstyled" size="md" shape="xl" className={applyButtonClass}>
              {applyContent}
            </ButtonLink>
          ) : (
            <Button variant="unstyled" size="md" shape="xl" className={applyButtonClass} disabled={!canApply}>
              {applyContent}
            </Button>
          )}
        </div>

        {/* Warnings */}
        {isClosed && <p className="text-xs text-red-600 text-center">Position closed</p>}
        {isDeadlineExpired && !isClosed && <p className="text-xs text-red-600 text-center">Application deadline expired</p>}
      </div>
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export default function RecruitmentGrid({
  heading = DEFAULT_CONTENT.heading,
  description = DEFAULT_CONTENT.description,
  jobs = DEFAULT_CONTENT.jobs,
  applyLabel = DEFAULT_CONTENT.applyLabel,
  applyHref = DEFAULT_CONTENT.applyHref,
  viewAllLabel = DEFAULT_CONTENT.viewAllLabel,
}: RecruitmentGridProps = {}) {
  const [showAll, setShowAll] = useState(false);
  // Archived openings are kept in the CMS but never shown to visitors.
  const visibleJobs = jobs.filter((job) => !job.archived);

  return (
    <section className="w-full px-4 sm:px-8 lg:px-16 xl:px-20 py-16 lg:py-24">
      <div className="max-w-420 mx-auto flex flex-col items-center gap-12 lg:gap-16">
        {/* Header */}
        <div className="flex flex-col items-center gap-3 text-center">
          <h2
            className="font-bold bg-clip-text text-transparent leading-tight"
            style={{
              fontFamily: "'Poppins', sans-serif",
              fontSize: "clamp(32px, 4.17vw, 64px)",
              backgroundImage:
                "linear-gradient(157.64deg, #00923F 12.704%, #3163FF 87.17%)",
            }}
          >
            {heading}
          </h2>
          <p
            className="text-[#606c83] font-normal"
            style={{
              fontFamily: "Inter, sans-serif",
              fontSize: "clamp(14px, 1.11vw, 21px)",
            }}
          >
            {description}
          </p>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 w-full items-stretch">
          {visibleJobs.map((job, idx) => {
            const hiddenOnMobile = idx >= 3 && !showAll;
            return (
              <div
                key={idx}
                className={hiddenOnMobile ? "hidden sm:block" : "block"}
              >
                <JobCard job={job} applyLabel={applyLabel} applyHref={applyHref} />
              </div>
            );
          })}
        </div>

        {/* View All — mobile only, hidden once expanded */}
        {!showAll && (
<Button variant="brand" size="bare" shape="pill" onClick={() => setShowAll(true)}
  className="px-10 py-4 text-base font-semibold sm:hidden">
            {viewAllLabel}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M6 9l6 6 6-6"
                stroke="white"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Button>
        )}
      </div>
    </section>
  );
}
