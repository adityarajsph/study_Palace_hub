"use client";

import type { StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";
import { useEffect, useRef, useState } from "react";
import { TeamMember } from "@/types/interfaces";

// ── Data ──────────────────────────────────────────────────────────────────
// Layout (reference):
//  Row 1–2 : Big card (2×2 span) + 4 small cards (2×2)
//  Row 3   : 4 cards
//  Row 4   : 4 cards

// Editable content (CMS). `featured*` is the big card; `members` are the 12 small cards in
// order: first 4 fill the 2×2 block beside the big card, the next 8 fill the two bottom rows.
export const DEFAULT_CONTENT = {
  eyebrow: "Meet Our Team",
  title: "People Behind Our Success",
  featuredName: "Dr. Ben Carter",
  featuredRole: "Director",
  featuredPhoto: "/home/team-paul.jpg",
  members: [
    { name: "Dr. Chloe Davis", role: "Chief Counselor",       photo: "/home/team-chloe.jpg" },
    { name: "Dr. Ethan Ford",  role: "Vice Chancellor",       photo: "/home/team-ethan.jpg" },
    { name: "Dr. Kara Lee",    role: "Marketing Director",    photo: "/home/team-kara.jpg"  },
    { name: "Dr. Leo Martin",  role: "IT Support",            photo: "/home/team-leo.jpg"   },
    { name: "Dr. Nadia Owen",  role: "Legal Counsel",         photo: "/home/team-nadia.jpg" },
    { name: "Dr. Paul Quinn",  role: "Financial Aid Officer", photo: "/home/team-paul.jpg"  },
    { name: "Dr. Ruth Stone",  role: "Research Director",     photo: "/home/team-ruth.jpg"  },
    { name: "Dr. Sam Taylor",  role: "HR Manager",            photo: "/home/team-sam.jpg"   },
    { name: "Dr. Uma Vance",   role: "Event Coordinator",     photo: "/home/team-uma.jpg"   },
    { name: "Dr. Will Xu",     role: "Professor of Anatomy",  photo: "/home/team-will.jpg"  },
    { name: "Dr. Yara Zafar",  role: "Head Librarian",        photo: "/home/team-yara.jpg"  },
    { name: "Dr. Amy Baker",   role: "Dean of Academics",     photo: "/home/team-amy.jpg"   },
  ],
};

export type MeetOurTeamMember = { name: string; role: string; photo: string | StaticImageData };

export type MeetOurTeamProps = {
  eyebrow?: string;
  title?: string;
  featuredName?: string;
  featuredRole?: string;
  featuredPhoto?: string | StaticImageData;
  members?: MeetOurTeamMember[];
};

interface CustomTeamMember extends Partial<TeamMember> {
  name: string;
  role: string;
  photo: string | StaticImageData;
}

interface MemberCardProps {
  member: CustomTeamMember;
  visible: boolean;
  index: number;
  featured?: boolean;
  /** Original design photo used when `member.photo` is empty/invalid. */
  fallbackPhoto?: string | StaticImageData;
}

// ── Individual member card ────────────────────────────────────────────────
function MemberCard({ member, visible, index, featured = false, fallbackPhoto }: MemberCardProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`relative overflow-hidden
        ${featured
          ? "col-span-2 aspect-4/5 md:row-span-2 md:aspect-auto"
          : "aspect-[0.7]"}
        transition-all duration-700 ease-out
        ${visible ? "translate-y-0 opacity-100" : "translate-y-7 opacity-0"}`}
      style={{ transitionDelay: `${0.05 + index * 0.06}s` }}
    >
      {/* Photo */}
      <OptionalImage
        src={member.photo}
        fallback={fallbackPhoto}
        alt={member.name}
        fill
        sizes={featured ? "(max-width:768px) 100vw, 660px" : "(max-width:768px) 50vw, 330px"}
        className={`object-cover transition-transform duration-600ms ease-out
          ${hovered ? "scale-[1.06]" : "scale-100"}`}
      />

      {/* Black gradient overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.9)_0%,rgba(0,0,0,0.45)_28%,rgba(0,0,0,0)_58%)]" />

      {/* Green hover tint */}
      <div
      style={{backgroundImage:` url("")`}}
        className={`absolute inset-0 bg-linear-to-t from-brand-green/20 
          to-transparent
          transition-opacity duration-400ms ${hovered ? "opacity-100" : "opacity-0"}`}
      />

      {/* Text — bottom-left */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-[clamp(2px,0.4vw,6px)] p-[clamp(10px,1.2vw,20px)]">
        {/* accent bar on hover */}
        <div
          className={`h-0.75 rounded-full bg-[#3aafa9] transition-all duration-400ms
            ${hovered ? "w-[clamp(20px,2vw,36px)]" : "w-0"}`}
        />

        {/* Name */}
        <p
          className={`m-0 font-semibold text-white font-['Inter',sans-serif]
            ${featured
              ? "text-[clamp(22px,2.4vw,40px)] leading-[1.2]"
              : "text-[clamp(13px,1.25vw,20px)] leading-tight"}`}
        >
          {member.name}
        </p>

        {/* Role */}
        <p
          className={`m-0 font-light text-white/80 font-['Lexend',sans-serif]
            ${featured
              ? "text-[clamp(11px,1vw,16px)]"
              : "text-[clamp(11px,0.8vw,13px)]"}`}
        >
          {member.role}
        </p>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────
export default function MeetOurTeam({
  eyebrow = DEFAULT_CONTENT.eyebrow,
  title = DEFAULT_CONTENT.title,
  featuredName = DEFAULT_CONTENT.featuredName,
  featuredRole = DEFAULT_CONTENT.featuredRole,
  featuredPhoto = DEFAULT_CONTENT.featuredPhoto,
  members = DEFAULT_CONTENT.members,
}: MeetOurTeamProps = {}) {
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -60px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={sectionRef} className="bg-linear-to-r from-[#e7f3ec] via-[#eef5f6] to-[#e9effb]">
      {/* ── Header ── */}
      <div className="flex flex-col items-center gap-[clamp(6px,0.42vw,8px)] px-[clamp(20px,4.17vw,80px)] pt-[clamp(32px,3.33vw,64px)]
       pb-[clamp(34px,2.08vw,40px)]">
        <p
          className={`m-0 text-center font-normal uppercase tracking-widest text-[#3aafa9]
            font-['Lexend',sans-serif] text-[clamp(12px,1.04vw,20px)] leading-8
            transition-all duration-700
            ${visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}
          style={{ transitionDelay: "0.18s" }}
        >
          {eyebrow}
        </p>

        <h2
          className={`m-0 text-center font-bold leading-[1.15] text-[clamp(28px,3.13vw,60px)]
            bg-linear-to-br from-brand-green to-brand-blue bg-clip-text text-transparent
            transition-all duration-700  
            ${visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}
          style={{ transitionDelay: "0.05s" }}
        >
          {title}
        </h2>
      </div>

      {/* ── Grid — exactly like reference image ── */}
   {/* max-w caps the grid on wide screens so the cards stay moderate in size (same layout, same aspect ratios). */}
   <div className="mx-auto grid max-w-[1240px] grid-cols-2 gap-[clamp(8px,0.9vw,14px)] px-[clamp(24px,8vw,140px)] pb-[clamp(32px,3.33vw,64px)] md:grid-cols-4">
        {/* Big card — 2 cols × 2 rows */}
        <MemberCard
          member={{ name: featuredName, role: featuredRole, photo: featuredPhoto }}
          visible={visible}
          index={0}
          featured
          fallbackPhoto={DEFAULT_CONTENT.featuredPhoto}
        />

        {/* 2×2 side cards (members 1–4), then bottom rows — 4 + 4 (members 5–12) */}
        {members.map((m, i) => (
          <MemberCard
            key={`${i}-${m.name}`}
            member={m}
            visible={visible}
            index={i + 1}
            fallbackPhoto={DEFAULT_CONTENT.members[i]?.photo}
          />
        ))}
      </div>
    </section>
  );
}