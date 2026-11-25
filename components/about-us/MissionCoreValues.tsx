import type { StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";

// ─────────────────────────────────────────────────────────────────────────────
// Shared colour tokens
// ─────────────────────────────────────────────────────────────────────────────
const GRAD  = "linear-gradient(115.73deg,#00923F 12.704%,#3163FF 87.17%)";
const GRAD2 = "linear-gradient(165deg,#00923F 12.704%,#3163FF 87.17%)";
const GRAD3 = "linear-gradient(153deg,#00923F 12.704%,#3163FF 87.17%)";
const LINE  = "#00923F";           // vertical / horizontal connector colour

// ─────────────────────────────────────────────────────────────────────────────
// Double-check icon  (line-md:check-all)
// ─────────────────────────────────────────────────────────────────────────────
function CheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden style={{ flexShrink: 0 }}>
      <path d="M1.5 12.5L7 18L14 8.5"  stroke="#00923F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M8   12.5L13.5 18L20.5 8.5" stroke="#3163FF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Photo with stacked gradient shadow
// shadowRight=true  → shadow peeks bottom-RIGHT  (Vision row)
// shadowRight=false → shadow peeks bottom-LEFT   (Mission / Goals rows)
// ─────────────────────────────────────────────────────────────────────────────
interface StackedPhotoProps {
  src: string | StaticImageData;
  fallback: string | StaticImageData;
  alt: string;
  shadowRight?: boolean;
}

function StackedPhoto({ src, fallback, alt, shadowRight = false }: StackedPhotoProps) {
  return (
    <div style={{ position: "relative", width: "clamp(280px,38vw,562px)", height: "clamp(210px,29vw,424px)", flexShrink: 0 }} className="mcv-photo-mobile">
      {/* gradient shadow rect */}
      <div style={{
        position: "absolute",
        // shadow offset direction
        top:    shadowRight ? "6%"  : "6%",
        left:   shadowRight ? "4.5%" : "-4.5%",
        right:  shadowRight ? "-4.5%" : "4.5%",
        bottom: "-6%",
        backgroundImage: GRAD,
        borderRadius: 14,
        zIndex: 0,
      }} aria-hidden />
      {/* photo — always fills the container, sits on top */}
      <div style={{ position: "absolute", inset: 0, borderRadius: 14, overflow: "hidden", zIndex: 1 }}>
        <OptionalImage
          src={src}
          fallback={fallback}
          alt={alt}
          fill
          className="object-cover object-center"
          sizes="(max-width:768px) 90vw, 40vw"
        />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Text content block
// ─────────────────────────────────────────────────────────────────────────────
interface ContentBlockProps {
  title: string;
  grad: string;
  quote: string;
  subHead: string;
  bullets: string[];
  right?: boolean;
}

function ContentBlock({ title, grad, quote, subHead, bullets, right = false }: ContentBlockProps) {
  return (
    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 16, alignItems: right ? "flex-end" : "flex-start" }} className="mcv-content-mobile">

      {/* two short horizontal lines — bridge from vertical centre line */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: right ? "flex-end" : "flex-start" }} className="mcv-bridge-lines">
        <div style={{ width: 162, height: 3, borderRadius: 99, background: `linear-gradient(${right ? "270deg" : "90deg"},#00923F,#3163FF)` }} />
        <div style={{ width: 108, height: 3, borderRadius: 99, background: `linear-gradient(${right ? "270deg" : "90deg"},#00923F,#3163FF)`, opacity: 0.55 }} />
      </div>

      {/* gradient heading */}
      <h3 style={{
        fontFamily: "'Poppins',sans-serif",
        fontWeight: 500,
        fontSize: "clamp(36px,4.17vw,64px)",
        lineHeight: 1,
        margin: 0,
        backgroundImage: grad,
        WebkitBackgroundClip: "text",
        WebkitTextFillColor: "transparent",
        backgroundClip: "text",
        color: "transparent",
        textAlign: right ? "right" : "left",
        overflowWrap: "anywhere",
        minWidth: 0,
      }}>
        {title}
      </h3>

      {/* italic quote */}
      <p style={{
        fontFamily: "'Lexend',sans-serif",
        fontWeight: 300,
        fontSize: "clamp(13px,0.9vw,16px)",
        color: "#828294",
        lineHeight: "1.7",
        margin: 0,
        textAlign: right ? "right" : "left",
        overflowWrap: "anywhere",
        minWidth: 0,
      }}>
        {quote}
      </p>

      {/* sub-heading */}
      <p style={{
        fontFamily: "'Lexend',sans-serif",
        fontWeight: 600,
        fontSize: "clamp(14px,1.04vw,18px)",
        color: "#606c83",
        lineHeight: "1.5",
        margin: 0,
        textAlign: right ? "right" : "left",
        overflowWrap: "anywhere",
        minWidth: 0,
      }}>
        {subHead}
      </p>

      {/* bullet list */}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10, width: "100%" }}>
        {bullets.map((txt: string, i: number) => (
          <li key={i} style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: right ? "flex-end" : "flex-start" }}>
            {!right && <CheckIcon />}
            <span style={{
              fontFamily: "'Lexend',sans-serif",
              fontWeight: 300,
              fontSize: "clamp(13px,0.9vw,16px)",
              color: "#828294",
              lineHeight: "1.65",
              textAlign: right ? "right" : "left",
              overflowWrap: "anywhere",
              minWidth: 0,
            }}>
              {txt}
            </span>
            {right && <CheckIcon />}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Row data
// ─────────────────────────────────────────────────────────────────────────────
/** Photo shown beside every row in the original design. */
const ROW_IMAGE = "/home/about-graduation.jpg";

/** One row: the photo and text alternate sides (photo left on the 1st, 3rd, … row). */
export type MissionRow = {
  title: string;
  quote: string;
  subHead: string;
  bullets: string[];
  image: string | StaticImageData;
  /** Photo alt text; empty = the row title. */
  imageAlt: string;
};

const ROWS: MissionRow[] = [
  {
    title:   "Our Mission",
    imageAlt: "Our Mission",
    quote:   `"To guide students seamlessly through the MBBS abroad journey with expert counseling, transparent processes, and unwavering support, ensuring admission to top accredited universities."`,
    subHead: "Guiding Your MBBS Abroad Journey:",
    image:   ROW_IMAGE,
    bullets: [
      "Offer expert and personalized counseling for MBBS admissions abroad.",
      "Simplify the admission process with transparent and hassle-free guidance.",
      "Ensure students secure seats in top-ranked, MCI/WHO-recognized universities.",
      "Provide end-to-end support, from application to visa processing and travel.",
      "Assist with document preparation, university selection, and fee payment.",
      "Conduct pre-departure orientations for cultural and academic readiness.",
      "Maintain long-term support for students during their academic journey.",
    ],
  },
  {
    title:   "Our Vision",
    imageAlt: "Our Vision",
    quote:   `"To empower aspiring medical students by providing access to world-class education and transforming dreams of becoming global healthcare professionals into reality."`,
    subHead: "Empowering Future Healthcare Leaders:",
    image:   ROW_IMAGE,
    bullets: [
      "To empower aspiring medical students.",
      "Fostering global partnerships.",
      "Empower aspiring medical students to achieve their dreams.",
      "Provide access to globally recognized and accredited medical universities.",
      "Transform aspirations of becoming healthcare professionals into successful realities.",
      "Foster a generation of skilled, compassionate, and globally competent doctors.",
      "Bridge the gap between students and world-class medical education.",
    ],
  },
  {
    title:   "Our Goals",
    imageAlt: "Our Goals",
    quote:   `"To become the most trusted consultancy for MBBS abroad, helping students achieve academic excellence, cultural adaptability, and successful medical careers worldwide."`,
    subHead: "Building Trust, Ensuring Success:",
    image:   ROW_IMAGE,
    bullets: [
      "Foster cultural adaptability and successful medical careers worldwide.",
      "Become the most trusted and reliable MBBS abroad consultancy.",
      "Help students achieve academic excellence and professional growth.",
      "Build strong relationships with students and parents through transparency.",
      "Expand services to cover more countries and universities globally.",
      "Prepare students for licensing exams like FMGE, USMLE, and PLAB.",
      "Contribute to the global healthcare sector by nurturing skilled doctors.",
    ],
  },
];

/** Original content; every key is also an optional prop (CMS-editable). */
export const DEFAULT_CONTENT = {
  title: "Our Mission & Core Values",
  subtitle: "Uncover more additional about us and how we help make your dreams a reality.",
  rows: ROWS,
};

type MissionCoreValuesProps = {
  title?: string;
  subtitle?: string;
  rows?: MissionRow[];
};

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────
export default function MissionCoreValues({
  title = DEFAULT_CONTENT.title,
  subtitle = DEFAULT_CONTENT.subtitle,
  rows = DEFAULT_CONTENT.rows,
}: MissionCoreValuesProps = {}) {
  return (
    <section style={{ width: "100%", padding: "clamp(48px,6vw,96px) clamp(24px,5vw,120px)" }}>
      <style>{`
        @media (max-width: 639px) {
          .mcv-container-mobile { gap: clamp(24px, 3vw, 40px) !important; }
          .mcv-rows-container-mobile { gap: clamp(16px, 2vw, 24px) !important; }
          .mcv-row { flex-direction: column !important; gap: clamp(16px, 2vw, 24px) !important; }
          .mcv-half { 
            flex: 0 0 auto !important; 
            justify-content: flex-start !important; 
            padding-right: 0 !important; 
            padding-left: 0 !important; 
            width: 100% !important; 
            display: flex !important;
            flex-direction: column !important;
          }
          .mcv-half-image { order: 1 !important; }
          .mcv-half-content { order: 2 !important; }
          .mcv-center-line { display: none !important; }
          .mcv-bridge-lines { display: none !important; }
          .mcv-card-mobile { 
            background: #ffffff !important; 
            border-radius: clamp(12px, 2vw, 16px) !important; 
            padding: clamp(16px, 2.5vw, 20px) !important; 
            box-shadow: 0 4px 12px rgba(0,0,0,0.08) !important;
            gap: clamp(16px, 2vw, 24px) !important;
            flex-direction: column !important;
          }
          .mcv-photo-mobile { 
            width: 100% !important; 
            flexShrink: 1 !important; 
            height: auto !important;
            aspect-ratio: 16/10 !important;
          }
          .mcv-content-mobile { 
            text-align: left !important; 
            align-items: flex-start !important; 
            gap: clamp(12px, 1.5vw, 16px) !important;
          }
          .mcv-content-mobile h3 { text-align: left !important; }
          .mcv-content-mobile p { text-align: left !important; }
          .mcv-content-mobile ul { gap: clamp(6px, 1vw, 10px) !important; }
          section { padding: clamp(32px, 4vw, 64px) 16px !important; }
        }
      `}</style>
      <div style={{ maxWidth: 1680, margin: "0 auto", display: "flex", flexDirection: "column", gap: 80 }} className="mcv-container-mobile">

        {/* ── Section header ── */}
        <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
          <h2 style={{
            fontFamily: "'Poppins',sans-serif",
            fontWeight: 700,
            fontSize: "clamp(32px,4.17vw,64px)",
            lineHeight: 1.2,
            margin: 0,
            backgroundImage: "linear-gradient(170deg,#00923F 12.704%,#3163FF 87.17%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text",
            color: "transparent",
          }}>
            {title}
          </h2>
          <p style={{
            fontFamily: "Inter,sans-serif",
            fontWeight: 400,
            fontSize: "clamp(14px,1.11vw,21px)",
            color: "#79859b",
            lineHeight: 1.5,
            maxWidth: 680,
            margin: 0,
          }}>
            {subtitle}
          </p>
        </div>

        {/* ── Rows with centre vertical line ── */}
        <div style={{ position: "relative" }}>

          {/* vertical green line through the centre */}
          <div aria-hidden className="mcv-center-line" style={{
            position: "absolute",
            left: "50%",
            top: 0,
            bottom: 0,
            width: 2,
            transform: "translateX(-50%)",
            background: LINE,
            zIndex: 0,
          }} />

          <div style={{ display: "flex", flexDirection: "column", gap: 96, position: "relative", zIndex: 1 }} className="mcv-rows-container-mobile">
            {rows.map((row, index) => {
              // Layout alternates like the original Mission / Vision / Goals rows.
              const imgLeft = index % 2 === 0;
              const grad = imgLeft ? GRAD2 : GRAD3;
              const photo = (shadowRight: boolean) => (
                <StackedPhoto
                  src={row.image}
                  fallback={ROWS[index]?.image ?? ROW_IMAGE}
                  alt={row.imageAlt || row.title}
                  shadowRight={shadowRight}
                />
              );
              return (
              <div
                key={index}
                className="mcv-row mcv-card-mobile"
                style={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "flex-start",
                  gap: 0,
                }}
              >
                {/* LEFT HALF — always paddingRight: 48 to clear the center line */}
                <div
                  className={`mcv-half ${imgLeft ? "mcv-half-image" : "mcv-half-content"}`}
                  style={{ flex: 1, display: "flex", justifyContent: "flex-end", paddingRight: 48 }}
                >
                  {imgLeft
                    ? photo(false)
                    : <ContentBlock
                        title={row.title}
                        grad={grad}
                        quote={row.quote}
                        subHead={row.subHead}
                        bullets={row.bullets}
                        right={true}
                      />
                  }
                </div>

                {/* RIGHT HALF — always paddingLeft: 48 to clear the center line */}
                <div
                  className={`mcv-half ${imgLeft ? "mcv-half-content" : "mcv-half-image"}`}
                  style={{ flex: 1, paddingLeft: 48 }}
                >
                  {imgLeft
                    ? <ContentBlock
                        title={row.title}
                        grad={grad}
                        quote={row.quote}
                        subHead={row.subHead}
                        bullets={row.bullets}
                        right={false}
                      />
                    : photo(true)
                  }
                </div>
              </div>
              );
            })}
          </div>
        </div>

      </div>
    </section>
  );
}
