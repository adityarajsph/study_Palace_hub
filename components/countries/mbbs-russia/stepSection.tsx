/**
 * Admission Process band (shared by the country layouts: CMS country page, built-in Russia/Kyrgyzstan layout,
 * CMS preview and CountryEntryPage).
 *
 * Layout: dark navy band; on the left the existing country photo with a navy overlay and the SPH logo badge;
 * on the right the gradient heading and the admission steps in their own vertically scrollable container
 * (only that container scrolls). Single column on mobile. Every entry of `steps` renders, in order.
 */
import image1 from "@/public/countries/logo.jpg";
import image2 from "@/public/home/blog-graduation.jpg";
import type { InfoCardProps } from "@/components/ui/infoCard";
import Image from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";
import { COUNTRY_CONTENT, CARD_GRADIENTS } from "@/lib/constants";

/* Fallback copy lives in lib/constants.tsx -> COUNTRY_CONTENT.russia */
const RUSSIA = COUNTRY_CONTENT.russia;

export type AdmissionProcessProps = {
  /** Gradient heading. */
  heading?: string;
  /** Numbered step cards. */
  steps?: InfoCardProps["card"][];
  /** Left photo; the built-in one when empty. */
  image?: string;
};

export default function AdmissionProcess({
  heading = RUSSIA.admissionHeading ?? "",
  steps = (RUSSIA.admissionSteps ?? []) as InfoCardProps["card"][],
  image,
}: AdmissionProcessProps) {
  return (
    <section
      aria-labelledby="admission-process-heading"
      className="relative w-full overflow-hidden bg-[#000B1A] text-white"
    >
      <div className="relative grid grid-cols-1 lg:grid-cols-[minmax(0,42%)_1fr]">
        {/* Left: existing photo, navy overlay, logo badge. Stacks above the steps on mobile. */}
        <div className="relative min-h-55 overflow-hidden rounded-b-[2.5rem] sm:min-h-72 lg:min-h-full lg:rounded-b-none lg:rounded-r-[4rem]">
          <OptionalImage
            src={image}
            fallback={image2}
            alt=""
            fill
            sizes="(max-width: 1023px) 100vw, 42vw"
            className="object-cover object-center"
          />
          <div aria-hidden="true" className="absolute inset-0 bg-linear-to-r from-[#000B1A]/75 via-[#000B1A]/60 to-[#000B1A]/85" />
          <div className="absolute left-5 top-5 z-10 h-16 w-16 shrink-0 overflow-hidden rounded-full bg-white ring-2 ring-white/30 sm:left-8 sm:top-8 sm:h-20 sm:w-20">
            <Image src={image1} alt="SPH logo" fill sizes="80px" className="object-cover" />
          </div>
        </div>

        {/* Right: heading + scrollable steps. */}
        <div className="relative z-10 flex flex-col justify-center gap-5 px-5 py-8 sm:px-8 sm:py-10 lg:px-12 lg:py-10">
          <div className="flex items-stretch gap-3 sm:gap-4">
            <span aria-hidden="true" className="w-1.25 shrink-0 rounded-full bg-[#0B8A3D]" />
            <h2
              id="admission-process-heading"
              className="font-['Hanken_Grotesk',sans-serif] text-[24px] leading-[1.15] font-semibold tracking-[-0.01em] sm:text-[28px] lg:text-[30px] xl:text-[32px]"
              style={{
                backgroundImage: "linear-gradient(149.75deg, #00923F 12.7%, #3163FF 87.2%)",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
              }}
            >
              {heading}
            </h2>
          </div>

          {/* Only this container scrolls (wheel, trackpad, touch, keyboard). Height is viewport-aware on mobile
              and capped on desktop so about two to three steps show at once. */}
          <div
            role="region"
            tabIndex={0}
            aria-label="Admission process steps"
            className="flex w-full max-w-xl flex-col gap-3 overflow-y-auto overscroll-contain rounded-2xl bg-white p-3 shadow-lg max-h-[min(58vh,420px)] sm:max-h-[400px] sm:p-4 lg:max-h-[360px] focus:outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#2F6FED]"
            style={{ scrollbarWidth: "thin", scrollbarColor: "#B7C7DD transparent" }}
          >
            {steps.map((card, i) => (
              <article
                key={i}
                className="shrink-0 rounded-xl border border-[#e6eef8] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)] sm:px-5 sm:py-4"
              >
                <h3
                  className="flex flex-wrap items-baseline gap-x-2 font-['Hanken_Grotesk',sans-serif] font-medium leading-tight"
                >
                  <span
                    className="text-2xl sm:text-3xl"
                    style={{ backgroundImage: CARD_GRADIENTS, WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", color: "transparent" }}
                  >
                    {card.number}
                  </span>
                  <span
                    className="text-base sm:text-lg"
                    style={{ backgroundImage: CARD_GRADIENTS, WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", color: "transparent" }}
                  >
                    {card.title.trim()}
                  </span>
                </h3>
                <div className="mt-1.5 font-['DM_Sans',sans-serif] text-sm leading-relaxed text-[#485f84] sm:text-[15px]">
                  {card.description}
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
