"use client";

import type { StaticImageData } from "next/image";
import { useEffect, useRef, useState } from "react";
import OptionalImage from "@/components/ui/OptionalImage";

type ServiceItem = { title: string; icon: string | StaticImageData };

export const DEFAULT_CONTENT = {
  tagline: "Tailored Guidance",
  title: "Our Personalised Services",
  subtitle: "Services tailored to perfectly fit your needs.",
  // ── Service cards — exact order from Figma (row-by-row, 3 cols) ────────
  services: [
    // Row 1
    { title: "One-to-One Career Counselling",    icon: "/home/service-onetoone.png"    },
    { title: "University Selection Assistance.", icon: "/home/service-university.png"  },
    { title: "Admission Guidance.",              icon: "/home/service-admission.png"   },
    // Row 2
    { title: "Visa & Documentation Support.",    icon: "/home/service-visa.png"        },
    { title: "Travel & Pre-Departure Assistance.", icon: "/home/service-travel.png"   },
    { title: "Continuous Student Support",       icon: "/home/service-student.png"    },
    // Row 3
    { title: "On-Arrival Benefits.",             icon: "/home/service-arrival.png"    },
    { title: "Indian Food & Lifestyle Support.", icon: "/home/service-food.png"       },
    { title: "Accommodation Guidance",           icon: "/home/service-accommodation.png" },
  ] as ServiceItem[],
};

type PersonalisedServicesProps = {
  tagline?: string;
  title?: string;
  subtitle?: string;
  services?: ServiceItem[];
};

// ── Single card ────────────────────────────────────────────────────────────
function ServiceCard({ title, icon, visible, index }: { title: string; icon: string | StaticImageData; visible: boolean; index: number }) {
  // Empty/invalid CMS icon falls back to the original icon in the same position.
  const fallbackIcon = DEFAULT_CONTENT.services[index % DEFAULT_CONTENT.services.length].icon;
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="relative flex items-center gap-[14px] overflow-hidden group cursor-pointer select-none rounded-xl"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        padding: "clamp(14px, 1.25vw, 22px)",
        backgroundColor: "#ffffff",
        border: `1.5px solid ${hovered ? "#00923F" : "#e2ece6"}`,
        boxShadow: hovered
          ? "0 12px 28px -6px rgba(0, 146, 63, 0.18), 0 4px 12px rgba(0, 0, 0, 0.04)"
          : "0 2px 10px rgba(0, 0, 0, 0.04)",
        transform: hovered ? "translateY(-4px)" : "translateY(0)",
        transition: "all 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
        opacity: visible ? 1 : 0,
        transitionDelay: `${0.04 + index * 0.04}s`,
      }}
    >
      {/* Soft Green Top-Right Gradient Glow on hover */}
      <div
        className="absolute top-0 right-0 w-24 h-24 pointer-events-none transition-opacity duration-300"
        style={{
          background: "radial-gradient(circle at top right, rgba(0, 146, 63, 0.12) 0%, transparent 70%)",
          opacity: hovered ? 1 : 0,
        }}
      />

      {/* Elegant Bottom Accent Bar */}
      <div
        className="absolute bottom-0 left-0 right-0 h-[2.5px] transition-all duration-300"
        style={{
          background: hovered
            ? "linear-gradient(90deg, #00923F 0%, #34d399 50%, #3163FF 100%)"
            : "transparent",
        }}
      />

      {/* Icon box - light greenish white container */}
      <div
        className="relative shrink-0 rounded-xl flex items-center justify-center p-2 transition-all duration-300"
        style={{
          width: "clamp(44px, 3.4vw, 60px)",
          height: "clamp(44px, 3.4vw, 60px)",
          backgroundColor: hovered ? "#edf8f2" : "#f4f9f6",
          border: `1px solid ${hovered ? "#b8e6cb" : "#e1eee7"}`,
          boxShadow: hovered ? "0 4px 12px rgba(0, 146, 63, 0.12)" : "none",
        }}
      >
        <OptionalImage
          src={icon}
          fallback={fallbackIcon}
          alt={title}
          fill
          className="object-contain p-1.5 transition-transform duration-300 group-hover:scale-105"
          sizes="(min-width: 1765px) 58px, (min-width: 1294px) calc(3.4vw - 2px), 42px"
        />
      </div>

      {/* Title */}
      <p
        className="font-medium text-[#112437] group-hover:text-brand-green transition-colors"
        style={{
          fontFamily: "'Inter', sans-serif",
          fontSize: "clamp(13px, 0.88vw, 16px)",
          lineHeight: "clamp(20px, 1.45vw, 26px)",
          margin: 0,
          overflowWrap: "anywhere",
          minWidth: 0,
        }}
      >
        {title}
      </p>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────
export default function PersonalisedServices({
  tagline = DEFAULT_CONTENT.tagline,
  title = DEFAULT_CONTENT.title,
  subtitle = DEFAULT_CONTENT.subtitle,
  services = DEFAULT_CONTENT.services,
}: PersonalisedServicesProps = {}) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
      },
      { threshold: 0, rootMargin: "0px 0px -60px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <style>{`
        @keyframes psFadeUp {
          0%   { opacity: 0; transform: translateY(22px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .ps-title { opacity: 0; }
        .ps-title.in { animation: psFadeUp 0.8s 0.05s forwards cubic-bezier(0.22,1,0.36,1); }
        .ps-sub   { opacity: 0; }
        .ps-sub.in   { animation: psFadeUp 0.7s 0.18s forwards cubic-bezier(0.22,1,0.36,1); }

        .ps-grid { display: grid; grid-template-columns: repeat(3, 1fr); }
        @container (max-width: 767px) {
          .ps-grid { grid-template-columns: repeat(1, 1fr); }
        }
      `}</style>

      <section
        ref={sectionRef}
        className="relative overflow-hidden bg-[#f4faf6] text-[#0d1b2e]"
        style={{
          padding: "clamp(48px, 5.2vw, 96px) clamp(20px, 4.17vw, 80px)",
        }}
      >
        {/* Soft greenish ambient gradients */}
        <div className="absolute inset-0 pointer-events-none z-0">
          <div
            className="absolute -top-24 right-0 w-125 h-125 rounded-full blur-3xl opacity-40"
            style={{
              background: "radial-gradient(circle, rgba(167, 243, 208, 0.6) 0%, rgba(255, 255, 255, 0) 70%)",
            }}
          />
          <div
            className="absolute -bottom-24 -left-20 w-[450px] h-[450px] rounded-full blur-3xl opacity-35"
            style={{
              background: "radial-gradient(circle, rgba(187, 247, 208, 0.5) 0%, rgba(219, 234, 254, 0) 70%)",
            }}
          />
        </div>

        {/* ── Centered max-width container ── */}
        <div
          className="relative z-10"
          style={{
            maxWidth: "clamp(600px, 71.04vw, 1364px)",
            margin: "0 auto",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "clamp(24px, 2.5vw, 48px)",
          }}
        >
          {/* ── Header ── */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "clamp(6px, 0.63vw, 12px)",
            }}
          >
            {/* Tagline / Subtitle small */}
            <p
              className="text-brand-green font-semibold tracking-[0.85px] uppercase"
              style={{
                fontFamily: "'Lexend', sans-serif",
                fontSize: "clamp(12px, 0.83vw, 14px)",
                margin: 0,
              }}
            >
              {tagline}
            </p>

            {/* Title */}
            <h2
              className={`ps-title${visible ? " in" : ""} font-bold text-center bg-linear-to-r from-brand-green via-[#028a3e] to-[#1e50d8] bg-clip-text text-transparent`}
              style={{
                fontFamily: "'Poppins', sans-serif",
                fontSize: "clamp(28px, 3.33vw, 52px)",
                lineHeight: "clamp(34px, 3.6vw, 60px)",
                margin: 0,
              }}
            >
              {title}
            </h2>

            {/* Subtitle */}
            <p
              className={`ps-sub${visible ? " in" : ""} text-center font-normal text-[#5b6e77]`}
              style={{
                fontFamily: "'Lexend', sans-serif",
                fontSize: "clamp(13px, 0.94vw, 17px)",
                lineHeight: "26px",
                margin: 0,
              }}
            >
              {subtitle}
            </p>
          </div>

          {/* ── Service grid — one card per row on narrow containers, three across on wide ones ── */}
          <div
            className="ps-grid"
            style={{
              containerType: "inline-size",
              gap: "clamp(12px, 1.4vw, 24px)",
              width: "100%",
            }}
          >
            {services.map((s, i) => (
              <ServiceCard
                key={i}
                title={s.title}
                icon={s.icon}
                visible={visible}
                index={i}
              />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
