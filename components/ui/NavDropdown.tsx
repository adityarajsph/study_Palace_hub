"use client";

import Image from "next/image";
import { ReactNode, ComponentType } from "react";
import {
  Building2,
  BriefcaseBusiness,
  Handshake,
  ConciergeBell,
  Newspaper,
  CalendarDays,
  BookOpen,
  Film,
  Image as ImageIcon,
  Video,
  LucideProps,
} from "lucide-react";
import DropdownItem, { DropdownItemData } from "./dditems";
import type { NavbarIcon, NavbarMenuItem } from "./navbarContent";
import { bgColor } from "./Navbar";

export interface DropdownPanelProps {
  onEnter?: () => void;
  onLeave?: () => void;
  children: ReactNode;
}

function DropdownPanel({ onEnter, onLeave, children }: DropdownPanelProps) {
  return (
    <div className={`d-panel ${bgColor}`}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      role="dialog"
      style={{
        position:             "absolute",
        top:                  "calc(100% + 10px)",
        left:                 "50%",
        transform:            "translateX(-50%)",
        zIndex:               9999,
        width:                440,
        maxWidth:             "calc(100vw - 32px)",
    
        backdropFilter:       "blur(24px) saturate(1.5)",
        WebkitBackdropFilter: "blur(24px) saturate(1.5)",
        borderRadius:         18,
        border:               "1px solid rgba(186,203,255,0.14)",
        boxShadow:            "0 20px 50px -8px rgba(0,0,0,0.7)",
        padding:              16,
        animation:            "np-in 0.16s ease forwards",
        fontFamily:           "'Plus Jakarta Sans','Inter',sans-serif",
        pointerEvents:        "auto",
      }}
    >
      {children}
    </div>
  );
}



export interface DropdownLayoutProps {
  imageSrc: string;
  imageAlt: string;
  items: DropdownItemData[];
  onClose?: () => void;
}

function DropdownLayout({ imageSrc, imageAlt, items, onClose }: DropdownLayoutProps) {
  return (
    <>
      <style>{`
        .nd-item:hover .nd-grad { opacity: 1 !important; }
        .nd-item:hover { border-color: transparent !important; }
      `}</style>

      <div className={`d-layout ${bgColor}`} style={{ display:"flex", gap:14, alignItems:"stretch" }}>
        <div style={{
          width:      160,
          flexShrink: 0,
          borderRadius: 12,
          overflow:   "hidden",
          backgroundColor: "#bacbff",
          position:   "relative",
          minHeight:  items.length > 2 ? 220 : 140,
        }}>
          <Image src={imageSrc} alt={imageAlt} fill style={{ objectFit:"cover" }} sizes="160px" />
        </div>

        <div style={{ display:"flex", flexDirection:"column", gap:8, justifyContent:"center", flex:1, minWidth:0 }}>
          {items.map((item, index) => (
            <DropdownItem key={`${index}-${item.label}`} href={item.href} icon={item.icon} label={item.label} onClose={onClose} />
          ))}
        </div>
      </div>
    </>
  );
}

export interface BaseDropdownProps {
  onClose?: () => void;
  onEnter?: () => void;
  onLeave?: () => void;
}

/** Icon names stored in the Navbar content (components/ui/navbarContent.ts) -> lucide icons. */
export const NAV_ICONS: Record<NavbarIcon, ComponentType<LucideProps>> = {
  building: Building2,
  concierge: ConciergeBell,
  briefcase: BriefcaseBusiness,
  handshake: Handshake,
  newspaper: Newspaper,
  calendar: CalendarDays,
  book: BookOpen,
  film: Film,
  image: ImageIcon,
  video: Video,
};

export interface MenuDropdownProps extends BaseDropdownProps {
  imageSrc: string;
  imageAlt: string;
  items: NavbarMenuItem[];
}

/** One Navbar dropdown (About Us, Collections, Gallery): image beside its links. */
export function MenuDropdown({ onClose, onEnter, onLeave, imageSrc, imageAlt, items }: MenuDropdownProps) {
  return (
    <DropdownPanel onEnter={onEnter} onLeave={onLeave}>
      <DropdownLayout
        imageSrc={imageSrc}
        imageAlt={imageAlt}
        items={items.map((item) => ({ label: item.label, href: item.href, icon: NAV_ICONS[item.icon] ?? Building2 }))}
        onClose={onClose}
      />
    </DropdownPanel>
  );
}
