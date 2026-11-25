"use client";

import OptionalImage from "@/components/ui/OptionalImage";

/** Original career welcome banner content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  /** Full-width photo behind the dark blue overlay. */
  backgroundImage: "/about-us/career/welcome.webp",
  backgroundImageAlt: "Students graduation background",
  heading: "Welcome to Study Palace Hub!",
  description:
    "At Study Palace Hub Pvt. Ltd., we believe in the power of education to transform lives. We're not just a company; we're a passionate team dedicated to fostering a love of learning and creating a brighter future for students.",
};

type WelcomeBannerProps = {
  backgroundImage?: string;
  backgroundImageAlt?: string;
  heading?: string;
  description?: string;
};

export default function WelcomeBanner({
  backgroundImage = DEFAULT_CONTENT.backgroundImage,
  backgroundImageAlt = DEFAULT_CONTENT.backgroundImageAlt,
  heading = DEFAULT_CONTENT.heading,
  description = DEFAULT_CONTENT.description,
}: WelcomeBannerProps = {}) {
  return (
    <section className="relative w-full overflow-hidden flex flex-col justify-center items-center gap-16 py-12 px-12"
      style={{ height: "clamp(200px, 25.36vw, 487px)" }}
    >
      {/* Background Image */}
      <OptionalImage
        src={backgroundImage}
        fallback={DEFAULT_CONTENT.backgroundImage}
        alt={backgroundImageAlt}
        fill
        className="object-cover object-center"
        priority
      />

      {/* Dark blue overlay */}
      <div className="absolute inset-0 bg-[rgba(10,36,114,0.82)]" />

      {/* Content */}
      <div className="relative z-10 self-stretch flex flex-col justify-start items-center gap-12">
        <div className="self-stretch flex flex-col justify-start items-center gap-4">

          {/* Heading row */}
          <div className="self-stretch inline-flex justify-center items-center gap-2.5">
            <h1
              className="text-center text-white text-[clamp(22px,3.33vw,64px)] font-extrabold font-['Inter'] leading-[1.2]"
              style={{ width: "clamp(300px, 55.67vw, 1068.91px)" }}
            >
              {heading}
            </h1>
          </div>

          {/* Body text row */}
          <div className="self-stretch inline-flex justify-center items-center gap-2.5">
            <p
              className="text-center text-white/90 text-[clamp(13px,1.04vw,20px)] font-normal font-['Inter'] leading-[1.6]"
              style={{ width: "clamp(300px, 58.87vw, 1130.38px)" }}
            >
              {description}
            </p>
          </div>

        </div>
      </div>
    </section>
  );
}
