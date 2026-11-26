import { Fragment } from "react";
import HeadingOfCard from "@/components/ui/HeadingOfCard";

/**
 * Gradient heading + drop-cap intro text (the "Know More About Us" block of About Us and the
 * "Services At Study Palace Hub" block of Services). Renders exactly the markup those pages wrote
 * inline: <p>[large first letter]<lead></p><p>paragraphs joined by two line breaks</p>.
 * `lead` continues straight after the drop cap (no space). No "use client": usable from server
 * and client components.
 */
export type DropCapIntroSize = "large" | "small";

export type DropCapIntroContent = {
  title: string;
  /** Large first letter. */
  dropCap: string;
  /** Rest of the first line, right after the drop cap. */
  lead: string;
  /** Second block; paragraphs are separated by a blank line (two <br/>). */
  paragraphs: string[];
  /** "large" = About Us drop cap, "small" = Services drop cap (design, not editable). */
  size: DropCapIntroSize;
};

export const ABOUT_INTRO_DEFAULTS: DropCapIntroContent = {
  title: "Know More About Us",
  dropCap: "W",
  lead: "elcome to Study Palace Hub, a premier Medical Education Consultancy in Delhi, India. Our mission is to assist",
  paragraphs: [
    "aspiring medical students in realizing their dreams of studying MBBS Abroad by providing exceptional guidance and support throughout the entire admission process.",
    "At Study Palace Hub, we recognize that the decision to study abroad can be daunting, particularly for those pursuing a career in medicine. That's why we have a dedicated team of experienced counselors and professionals committed to making the process as smooth and stress-free as possible for our clients.",
  ],
  size: "large",
};

export const SERVICES_INTRO_DEFAULTS: DropCapIntroContent = {
  title: "Services At Study Palace Hub",
  dropCap: "A",
  lead: "t Study Palace Hub, we not only assist you with the admissions process for your MBBS in Abroad, but we also guide",
  paragraphs: [
    "you every step of the way. We are here to support you throughout your medical education, helping you obtain your degree and pursue the career of your dreams. Our comprehensive services make studying MBBS Abroad easier, simpler, and hassle-free, allowing you to fully enjoy the experience and maximize its benefits!",
  ],
  size: "small",
};

/** Default content (About Us). `size` is design only and has no CMS field. */
export const DEFAULT_CONTENT = ABOUT_INTRO_DEFAULTS;

export const DROP_CAP_SIZE: Record<DropCapIntroSize, string> = {
  large: "text-[2rem] sm:text-[2.3rem]",
  small: "text-[1.25rem] sm:text-[1.8rem]",
};

export type DropCapIntroProps = Partial<DropCapIntroContent> & {
  /** Heading alignment; "center" is used by the Services intro. Default "start" (About Us unchanged). */
  titleAlign?: "start" | "center";
  /** Extra classes for the text block (e.g. a max width and centring). Default none. */
  bodyClassName?: string;
  /** Small blue label shown above the heading. Default none (About Us unchanged). */
  eyebrow?: string;
};

export default function DropCapIntro({
  title = DEFAULT_CONTENT.title,
  dropCap = DEFAULT_CONTENT.dropCap,
  lead = DEFAULT_CONTENT.lead,
  paragraphs = DEFAULT_CONTENT.paragraphs,
  size = DEFAULT_CONTENT.size,
  titleAlign = "start",
  bodyClassName = "",
  eyebrow,
}: DropCapIntroProps) {
  const dropCapSize = DROP_CAP_SIZE[size] ?? DROP_CAP_SIZE.large;
  const blocks = (paragraphs ?? []).filter((paragraph) => typeof paragraph === "string" && paragraph.trim() !== "");
  const fullFirstParagraph = `${dropCap}${lead}`;

  return (
    <HeadingOfCard type="bold" title={title} align={titleAlign} eyebrow={eyebrow ? (
      <p className="m-0 text-center text-[14px] sm:text-[15px] font-semibold leading-tight text-[#3163FF]" style={{ fontFamily: "'Poppins', sans-serif" }}>
        {eyebrow}
      </p>
    ) : undefined} description={
      <>
        <div
          className={`flex flex-col text-[#606c83] ${bodyClassName}`.trim()}
          style={{ fontFamily: "'Lexend', sans-serif", fontWeight: 300 }}
        >
          {/* Mobile: render the full paragraph as ordinary continuous text, no split first letter. */}
          <p className="block sm:hidden text-base sm:text-lg leading-relaxed">
            {fullFirstParagraph}
          </p>
          {/* Desktop: keep the existing drop-cap presentation with floated first letter. */}
          <p className="hidden sm:block text-base flex justify-start items-end sm:text-lg leading-relaxed">
            {dropCap && (
              <span
                className={`font-normal ${dropCapSize} leading-none`}
                style={{ fontFamily: "Inter, sans-serif", float: "left" }}
              >
                {dropCap}
              </span>
            )}
            {lead}
          </p>

          <p className="text-base sm:text-lg leading-relaxed">
            {blocks.map((paragraph, i) => (
              <Fragment key={i}>
                {i > 0 && <><br/><br/></>}
                {paragraph}
              </Fragment>
            ))}
          </p>
        </div>
      </>
    } />
  );
}
