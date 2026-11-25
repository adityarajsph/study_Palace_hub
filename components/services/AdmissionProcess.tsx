"use client";
import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";

/** One step card (CMS row). Its number is its position; cards alternate left / right. */
export type AdmissionStep = { title: string; description: string };

/** Original content of the admission process; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  heading: "Admission Process",
  subheading: "A Step-by-Step Guide to How Nominations Are Made",
  steps: [
    {
      title: "Research & Apply",
      description:
        "Choose WHO/MCI-recognized universities, check eligibility (50% in PCB), gather documents, apply online, and receive the admission letter.",
    },
    {
      title: "Visa & Travel",
      description:
        "Apply for a student visa with an admission letter, pay tuition fees, book flights, and complete university registration upon arrival.",
    },
    {
      title: "Start MBBS Program",
      description:
        "Begin the 6-year course (including internship), learn basic Russian (optional), and participate in clinical practice for hands-on experience.",
    },
    {
      title: "Post-Admission Steps",
      description:
        "Prepare for licensing exams (FMGE/USMLE), stay updated on deadlines, and maintain academic performance for a successful medical career.",
    },
  ] as AdmissionStep[],
  registerLabel: "Register Now",
  /** "Register Now" had no destination; registration starts with the enquiry form. "" = non-navigating button. */
  registerHref: "/contact-us",
};

type AdmissionProcessProps = {
  heading?: string;
  subheading?: string;
  steps?: AdmissionStep[];
  registerLabel?: string;
  registerHref?: string;
};

/* Mobile-only: disable the SVG timeline and absolute card positioning, stack cards vertically with natural content height. Desktop keeps the original timeline. */
const ADMISSION_MOBILE_CSS = `
  @media (max-width: 639px) {
    .admission-mobile-container { height: auto !important; min-height: auto !important; }
    .admission-mobile-card { position: static !important; top: auto !important; left: auto !important; right: auto !important; width: 100% !important; transform: none !important; margin-bottom: clamp(16px, 2vw, 20px) !important; }
    .admission-mobile-card .relative.flex.items-center { flex-direction: column !important; align-items: flex-start !important; text-align: left !important; min-height: auto !important; padding: clamp(14px, 2vw, 18px) clamp(14px, 2vw, 18px) !important; }
    .admission-mobile-card .relative.flex.items-center > div.shrink-0 { margin-left: 0 !important; margin-right: 0 !important; margin-bottom: clamp(10px, 1.5vw, 12px) !important; width: clamp(40px, 5vw, 48px) !important; height: clamp(40px, 5vw, 48px) !important; }
    .admission-mobile-card .relative.flex.items-center > div.shrink-0 span { font-size: clamp(20px, 4vw, 24px) !important; }
    .admission-mobile-card h3 { text-align: left !important; font-size: clamp(16px, 3vw, 18px) !important; }
    .admission-mobile-card p { text-align: left !important; font-size: clamp(14px, 2.5vw, 15px) !important; line-height: 1.6 !important; }
    .admission-mobile-svg { display: none !important; }
  }
`;

export default function AdmissionProcess({
  heading = DEFAULT_CONTENT.heading,
  subheading = DEFAULT_CONTENT.subheading,
  steps = DEFAULT_CONTENT.steps,
  registerLabel = DEFAULT_CONTENT.registerLabel,
  registerHref = DEFAULT_CONTENT.registerHref,
}: AdmissionProcessProps = {}) {
  const pathRef = useRef<SVGPathElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pathLength, setPathLength] = useState(0);
  const [fillProgress, setFillProgress] = useState(0);

  useEffect(() => {
    if (pathRef.current) {
      setPathLength(pathRef.current.getTotalLength());
    }
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const windowH = window.innerHeight;
      const start = windowH * 0.85;
      const total = rect.height + start;
      const scrolled = start - rect.top;
      const progress = Math.min(1, Math.max(0, scrolled / total));
      setFillProgress(progress);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const dashOffset =
    pathLength > 0 ? pathLength * (1 - fillProgress) : pathLength;

  // SVG viewBox: 0 0 700 1060
  // The path threads through each card:
  //   - Odd steps (left): circle center at x=108, card spans x=80..580
  //   - Even steps (right): circle center at x=592, card spans x=120..620
  // Step vertical centers: 180, 380, 580, 780
  // Path:
  //   Start: top center dot (350, 20)
  //   Curve down-left to step1 circle (108, 180)
  //   Curve down-right to step2 circle (592, 380)
  //   Curve down-left to step3 circle (108, 580)
  //   Curve down-right to step4 circle (592, 780)
  //   Curve down-center to arrow (350, 1020)

  const PATH =
    "M 350 20 " +
    "C 350 80, 108 80, 108 140 " +
    "L 108 220 " +
    "C 108 300, 592 300, 592 340 " +
    "L 592 420 " +
    "C 592 500, 108 500, 108 540 " +
    "L 108 620 " +
    "C 108 700, 592 700, 592 740 " +
    "L 592 820 " +
    "C 592 900, 350 900, 350 960 " +
    "L 350 1000";

  return (
    <div className="min-h-screen w-full bg-linear-to-br from-slate-50 via-white to-blue-50 py-16 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-5xl font-extrabold text-green-700 leading-tight mb-3 tracking-tight">
            {heading}
          </h1>
          <p className="text-gray-400 text-lg font-light">
            {subheading}
          </p>
        </div>

        {/* Main container with SVG + Cards */}
        <div ref={containerRef} className="relative admission-mobile-container" style={{ height: "1100px" }}>
          <style>{ADMISSION_MOBILE_CSS}</style>
          {/* SVG path layer */}
          <svg
            className={`absolute inset-0 w-full h-full admission-mobile-svg`}
            viewBox="0 0 700 1060"
            preserveAspectRatio="xMidYMid meet"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id="lineGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#15803d" />
                <stop offset="100%" stopColor="#2563eb" />
              </linearGradient>
              <marker
                id="arrowGhost"
                markerWidth="10"
                markerHeight="7"
                refX="5"
                refY="3.5"
                orient="auto"
              >
                <polygon points="0 0, 10 3.5, 0 7" fill="#c7d2fe" />
              </marker>
              <marker
                id="arrowFilled"
                markerWidth="10"
                markerHeight="7"
                refX="5"
                refY="3.5"
                orient="auto"
              >
                <polygon points="0 0, 10 3.5, 0 7" fill="#2563eb" />
              </marker>
            </defs>

            {/* Ghost base path */}
            <path
              d={PATH}
              fill="none"
              stroke="#c7d2fe"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              markerEnd="url(#arrowGhost)"
            />

            {/* Animated gradient fill path */}
            <path
              ref={pathRef}
              d={PATH}
              fill="none"
              stroke="url(#lineGrad)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={pathLength || 9999}
              strokeDashoffset={dashOffset}
              markerEnd={fillProgress > 0.97 ? "url(#arrowFilled)" : undefined}
            />

            {/* Top dot */}
            <circle
              cx="350"
              cy="20"
              r="5"
              fill={fillProgress > 0.01 ? "#15803d" : "#c7d2fe"}
            />
          </svg>

          {/* Step Cards */}
          {steps.map((step, i) => {
            const number = i + 1;
            const isLeft = i % 2 === 0;
            // vertical center of each card in SVG coords (the path is drawn for 4 steps)
            const svgCenters = [180, 380, 580, 780];
            const svgH = 1060;
            const containerH = 1100;
            const topPx = ((svgCenters[i] ?? 180 + i * 200) / svgH) * containerH;

            return (
              <div
                key={i}
                className={`absolute admission-mobile-card`}
                style={{
                  top: `${topPx}px`,
                  transform: "translateY(-50%)",
                  left: isLeft ? "4%" : "14%",
                  right: isLeft ? "14%" : "4%",
                  width: "82%",
                }}
              >
                {/* Outer rounded border — the card */}
                <div
                  className={`relative flex items-center border-l-2 border-l-indigo-300 rounded-[2.5rem] bg-white/80 backdrop-blur-sm px-5 py-5 ${
                    isLeft ? "flex-row" : "flex-row-reverse"
                  }`}
                  style={{ minHeight: "110px" }}
                >
                  {/* Number circle — sits on the edge of the card border */}
                  <div
                    className="shrink-0 w-16 h-16 rounded-full flex items-center justify-center shadow-[11px_15px_21px_rgba(0,0,0,0.18)] z-10"
                    style={{
                      background: "linear-gradient(135deg, #15803d 0%, #2563eb 100%)",
                      marginLeft: isLeft ? "-2.5rem" : "1rem",
                      marginRight: isLeft ? "1rem" : "-2.5rem",
                    }}
                  >
                    <span className="text-white text-3xl font-extrabold leading-none">
                      {number}
                    </span>
                  </div>

                  {/* Text content */}
                  <div
                    className={`flex-1 ${
                      isLeft ? "text-left pl-2" : "text-right pr-2"
                    }`}
                  >
                    <h3 className="text-lg font-bold text-blue-900 mb-1 font-['Poppins']">
                      {step.title}
                    </h3>
                    <p className="text-gray-500 text-sm leading-relaxed font-['Poppins']">
                      {step.description}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Register Now */}
        <div className="flex justify-center -mt-4">
          {registerHref && registerHref !== "#" ? (
            <ButtonLink href={registerHref} variant="brand" className="px-16 py-4 rounded-full text-white text-xl font-normal shadow-lg hover:opacity-90 active:scale-95 transition-all"
              style={{ background: "linear-gradient(135deg, #15803d 0%, #2563eb 100%)" }}
            >
              {registerLabel}
            </ButtonLink>
          ) : (
          <Button variant="brand" className="px-16 py-4 rounded-full text-white text-xl font-normal shadow-lg hover:opacity-90 active:scale-95 transition-all"
            style={{ background: "linear-gradient(135deg, #15803d 0%, #2563eb 100%)" }}
          >
            {registerLabel}
          </Button>
          )}
        </div>
      </div>
    </div>
  );
}