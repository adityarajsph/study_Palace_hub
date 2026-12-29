"use client";

import { useState, useEffect, useRef, MouseEvent } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { GraduationCap, Stethoscope, ChevronRight, Search, X, Globe, Plane } from "lucide-react";
import { MenuDropdown, BaseDropdownProps } from "./NavDropdown";
import { NAVBAR_LOGIN_HREF, resolveNavbarContent, type NavbarContent, type NavbarProps } from "./navbarContent";
import { Button } from "@/components/ui/Button";
import { useHiddenCatalogue } from "@/components/ui/HiddenCatalogueProvider";
import { isHiddenItem } from "@/lib/cms/hidden-catalogue";

const BASE_FLAG_URL = "https://flagcdn.com/w320";
/** Student Login (Login menu) goes to the external student CRM — exact URL as supplied by the owner. */
const STUDENT_LOGIN_HREF = "https://crm.waytoabroad.in//sph_student/";

export interface CountryItem {
  id: number;
  name: string;
  flag: string;
  colleges: string[];
  emoji?: string;
  countryCode?: string | null;
  /** URL segment for /countries/<slug>; built-in items derive it from `name` */
  slug?: string;
}

const COUNTRIES_DATA: CountryItem[] = [
  { id:1,  name:"MBBS in Russia",   
        flag:`${BASE_FLAG_URL}/ru.png`,  colleges:["Kazan Federal University","Bashkir State Medical University","Kursk State Medical University","Crimea Federal University","Altai State Medical University"] },
  { id:2,  name:"MBBS in India",        flag:`${BASE_FLAG_URL}/in.png`,  colleges:["AIIMS New Delhi","CMC Vellore","JIPMER Puducherry","Maulana Azad Medical College","Grant Medical College"] },
  { id:3,  name:"MBBS in China",        flag:`${BASE_FLAG_URL}/cn.png`,  colleges:["Peking University Health Science Center","Fudan University Shanghai Medical College","Zhejiang University School of Medicine","Sun Yat-sen University","Tongji Medical College"] },
  { id:4,  name:"MBBS in Ukraine",      flag:`${BASE_FLAG_URL}/ua.png`,  colleges:["Bogomolets National Medical University","Kharkiv National Medical University","Danylo Halytsky Lviv National Medical University","Vinnytsya National Medical University","Zaporizhzhia State Medical University"] },
  { id:5,  name:"MBBS in Philippines",  flag:`${BASE_FLAG_URL}/ph.png`,  colleges:["University of Santo Tomas","University of the Philippines Manila","De La Salle Medical and Health Sciences Institute","Our Lady of Fatima University","Davao Medical School Foundation"] },
  { id:6,  name:"MBBS in Bangladesh",   flag:`${BASE_FLAG_URL}/bd.png`,  colleges:["Dhaka Medical College","Sir Salimullah Medical College","Chittagong Medical College","Rajshahi Medical College","Mymensingh Medical College"] },
  { id:7,  name:"MBBS in Kyrgyzstan",   flag:`${BASE_FLAG_URL}/kg.png`,  colleges:["Kyrgyz State Medical Academy","International School of Medicine","Osh State University Faculty of Medicine","Asian Medical Institute","Jalal-Abad State University"] },
  { id:8,  name:"MBBS in Nepal",        flag:`${BASE_FLAG_URL}/np.png`,  colleges:["Tribhuvan University Institute of Medicine","BP Koirala Institute of Health Sciences","Kathmandu University School of Medical Sciences","Manipal College of Medical Sciences","Nobel Medical College"] },
  { id:10, name:"MBBS in Georgia",      flag:`${BASE_FLAG_URL}/ge.png`,  colleges:["Tbilisi State Medical University","David Tvildiani Medical University","Caucasus International University","New Vision University","Geomedi University"] },
  { id:11, name:"MBBS in Armenia",      flag:`${BASE_FLAG_URL}/am.png`,  colleges:["Yerevan State Medical University","Mkhitar Heratsi Medical University","European Regional Academy","Armenian Medical Institute","Haybusak University"] },
  { id:12, name:"MBBS in Uzbekistan",   flag:`${BASE_FLAG_URL}/uz.png`,  colleges:["Tashkent Medical Academy","Samarkand State Medical Institute","Andijan State Medical Institute","Bukhara State Medical Institute","Fergana Medical Institute"] },
  { id:13, name:"MBBS in Kazakhstan",   flag:`${BASE_FLAG_URL}/kz.png`,  colleges:["Kazakh National Medical University","Astana Medical University","Karaganda Medical University","South Kazakhstan Medical Academy","Semey Medical University"] },
  { id:14, name:"MBBS in Tajikistan",   flag:`${BASE_FLAG_URL}/tj.png`,  colleges:["Avicenna Tajik State Medical University","Tajik Medical University","Russian-Tajik Slavonic University Medical Faculty","Institute of Postgraduate Medical Education","Khatlon State Medical University"] },
];

interface FlagIconProps {
  src: string;
  emoji?: string;
  alt: string;
  size?: number;
}

function FlagIcon({ src, emoji, alt, size = 26 }: FlagIconProps) {
  const [err, setErr] = useState<boolean>(false);
  if (err) {
    return (
      <span style={{ display:"flex", alignItems:"center", justifyContent:"center", width:size, height:size, borderRadius:5, background:"#d2ddff", fontSize:size*0.52, flexShrink:0, userSelect:"none" }} aria-label={alt}>
        {emoji || "🏳️"}
      </span>
    );
  }
  return (
    <div style={{ position:"relative", width:size, height:size, borderRadius:5, background:"#d2ddff", flexShrink:0, overflow:"hidden" }}>
      <Image src={src} alt={alt} fill style={{ objectFit:"cover" }} onError={() => setErr(true)} sizes={`${size}px`} />
    </div>
  );
}
export const bgColor= "bg-neutral-950/96";

const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/**
 * Countries published from the admin panel, fetched once from the public CMS API
 * and appended to the built-in list. Fails silently: the menu then just shows the
 * built-in countries.
 */
function usePublishedCountries(): { items: CountryItem[]; available: boolean } {
  const [items, setItems] = useState<CountryItem[]>([]);
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/content/countries")
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload: { data?: Array<{ id: string; slug: string; title: string; countryCode: string | null; flag: string | null }> } | null) => {
        if (cancelled || !payload?.data) return;
        setItems(payload.data.map((country, index) => ({
          id: index + 1000,
          name: country.title,
          slug: country.slug,
          countryCode: country.countryCode,
          flag: country.flag ?? `${BASE_FLAG_URL}/${country.countryCode?.toLowerCase() ?? "un"}.png`,
          colleges: [],
        })));
        setAvailable(true);
      })
      .catch(() => { /* built-in list stays available during database outages */ });
    return () => { cancelled = true; };
  }, []);
  return { items, available };
}

/** The built-in list (shown until the catalogue loads, or during an outage) without inactive countries. */
function useBuiltInCountries(): CountryItem[] {
  const hidden = useHiddenCatalogue();
  return COUNTRIES_DATA.filter((country) => !isHiddenItem(hidden, { name: country.name }));
}

type CountryCategory = "study" | "mbbs";

/** Study Abroad / MBBS Abroad switch, shared by the desktop mega-menu and the mobile drawer. */
function CategoryButton({ icon: Icon, label, active, onClick }: { icon: typeof Globe; label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className="relative flex h-11 w-full min-w-0 shrink-0 cursor-pointer items-center gap-2.5 overflow-hidden rounded-[11px] px-[11px] text-left text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      style={{ background:"rgba(255,255,255,0.07)", boxShadow:"inset 0 0 0 1px rgba(255,255,255,0.12)" }}
    >
      <span aria-hidden style={{ position:"absolute", inset:0, pointerEvents:"none", backgroundImage:"linear-gradient(147.53deg,#00923F 12.704%,#3163FF 87.17%)", opacity: active ? 1 : 0, transition:"opacity .2s ease" }} />
      <span className="relative flex size-7 shrink-0 items-center justify-center rounded-md" style={{ background:"rgba(255,255,255,0.18)" }}>
        <Icon size={15} strokeWidth={1.8} />
      </span>
      <span className="relative min-w-0 truncate text-[13px] font-medium">{label}</span>
    </button>
  );
}

/** Shown instead of the country list while Study Abroad is selected (desktop mega-menu and mobile drawer). */
function StudyAbroadComingSoon({ label }: { label: string }) {
  return (
    <div className="nb-soon flex min-w-0 flex-1 flex-col items-center justify-center rounded-xl px-5 py-7 text-center"
      style={{
        border:"1px solid rgba(186,203,255,0.14)",
        background:"radial-gradient(circle at 12% 0%,rgba(0,146,63,0.30),transparent 55%),radial-gradient(circle at 92% 100%,rgba(49,99,255,0.34),transparent 60%),rgba(255,255,255,0.03)",
      }}
    >
      {/* Graduation cap on a globe, with a flight path across it */}
      <div aria-hidden className="relative mb-4 h-[104px] w-[176px] text-white">
        <svg viewBox="0 0 176 104" fill="none" className="absolute inset-0 size-full">
          <path d="M12 84C38 22 104 2 154 26" stroke="rgba(186,203,255,0.55)" strokeWidth="1.5" strokeDasharray="4 5" strokeLinecap="round" />
          <circle cx="12" cy="84" r="4" fill="#00923F" stroke="white" strokeWidth="1.5" />
        </svg>
        <Globe size={92} strokeWidth={0.7} className="absolute left-[42px] top-[10px] opacity-25" />
        <span className="absolute left-[60px] top-[28px] flex size-14 items-center justify-center rounded-2xl"
          style={{ backgroundImage:"linear-gradient(147.53deg,#00923F 12.704%,#3163FF 87.17%)", boxShadow:"0 10px 26px -6px rgba(49,99,255,0.6)" }}>
          <GraduationCap size={30} strokeWidth={1.6} />
        </span>
        <Plane size={20} strokeWidth={1.6} fill="currentColor" className="absolute left-[150px] top-[18px] rotate-[70deg]" />
      </div>

      <span className="mb-3 rounded-full px-3 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#bacbff]"
        style={{ border:"1px solid rgba(186,203,255,0.28)", background:"rgba(186,203,255,0.08)" }}>
        Coming Soon
      </span>
      <h2 className="text-[24px] font-bold leading-tight text-white">{label}</h2>
      <p className="mt-1.5 text-[15px] font-semibold leading-snug text-[#bacbff]">Something Exciting Is Coming Soon!</p>
      <p className="mt-2.5 max-w-[380px] text-[13px] leading-relaxed text-white/70">
        We&rsquo;re working on bringing you new international study opportunities, universities and destinations. Stay tuned!
      </p>
    </div>
  );
}

function CountriesPanel({ onClose, onEnter, onLeave, extra, databaseAvailable, content }: BaseDropdownProps & { extra: CountryItem[]; databaseAvailable: boolean; content: NavbarContent }) {
  
  const [category,       setCategory]       = useState<CountryCategory>("mbbs");
  const [searchQuery,    setSearchQuery]    = useState<string>("");
  const [searchFocused,  setSearchFocused]  = useState<boolean>(false);
  const [hoveredCountry, setHoveredCountry] = useState<CountryItem | null>(null);
  const searchWrapRef                       = useRef<HTMLDivElement | null>(null);
  const clearTimer                          = useRef<NodeJS.Timeout | null>(null);

  const builtInCountries = useBuiltInCountries();
  const allCountries = databaseAvailable ? extra : builtInCountries;
  const filtered = searchQuery.trim()
    ? allCountries.filter(c => c.name.toLowerCase().includes(searchQuery.toLowerCase()))
    : allCountries;
  const activeHoveredCountry = hoveredCountry && filtered.some(c => c.id === hoveredCountry.id)
    ? hoveredCountry
    : null;
  const [collegeLists, setCollegeLists] = useState<Record<string, { name: string; slug: string }[]>>({});
  const selectedSlug = activeHoveredCountry?.slug;
  const collegeLoading = Boolean(databaseAvailable && selectedSlug && !Object.hasOwn(collegeLists, selectedSlug));
  useEffect(() => {
    if (!databaseAvailable || !selectedSlug || activeHoveredCountry?.colleges.length || Object.hasOwn(collegeLists, selectedSlug)) return;
    let cancelled = false;
    fetch(`/api/content/countries/${encodeURIComponent(selectedSlug)}/universities`)
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload: { data?: Array<{ name: string; slug: string | null }> } | null) => {
        if (!cancelled && payload?.data) setCollegeLists((current) => ({ ...current, [selectedSlug]: payload.data!.map((university) => ({ name: university.name, slug: university.slug || slugify(university.name) })) }));
      })
      .catch(() => {
        if (!cancelled) setCollegeLists((current) => ({ ...current, [selectedSlug]: [] }));
      });
    return () => { cancelled = true; };
  }, [activeHoveredCountry?.colleges.length, collegeLists, databaseAvailable, selectedSlug]);
  const visibleColleges = selectedSlug ? collegeLists[selectedSlug] ?? activeHoveredCountry?.colleges.map((name) => ({ name, slug: slugify(name) })) ?? [] : [];

  useEffect(() => {
    const h = (e: MouseEvent | Event) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) setSearchFocused(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const scheduleHide = () => { clearTimer.current = setTimeout(() => setHoveredCountry(null), 120); };
  const cancelHide   = () => { if (clearTimer.current) clearTimeout(clearTimer.current); };
  const setCountry   = (c: CountryItem) => { cancelHide(); setHoveredCountry(c); };
  useEffect(() => () => { if (clearTimer.current) clearTimeout(clearTimer.current); }, []);

  const searchExpanded = searchFocused || searchQuery.length > 0;
  return (
    <div
    className={`d-panel ${bgColor}`}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      role="dialog"
      aria-label="Countries mega-menu"
      style={{
        position:             "absolute",
        top:                  "calc(100% + 10px)",
        left:                 "50%",
        transform:            "translateX(-50%)",
        zIndex:               9999,
        width:                780,
        maxWidth:             "calc(100vw - 24px)",
        backdropFilter:       "blur(24px) saturate(1.5)",
        WebkitBackdropFilter: "blur(24px) saturate(1.5)",
        borderRadius:         18,
        border:               "1px solid rgba(186,203,255,0.13)",
        boxShadow:            "0 20px 50px -8px rgba(0,0,0,0.7)",
        padding:              16,
        animation:            "np-in 0.17s ease forwards",
        fontFamily:           "'Plus Jakarta Sans','Inter',sans-serif",
        pointerEvents:        "auto",
      }}
    >
      {/* 364px = search + country list, so switching category does not resize the panel */}
      <div style={{ display:"flex", gap:12, alignItems:"stretch", minHeight:364 }}>

        <div style={{ display:"flex", flexDirection:"column", gap:8, width:185, flexShrink:0 }}>
          <CategoryButton icon={GraduationCap} label={content.countriesStudyLabel} active={category === "study"} onClick={() => setCategory("study")} />
          <CategoryButton icon={Stethoscope} label={content.countriesMbbsLabel} active={category === "mbbs"} onClick={() => setCategory("mbbs")} />

          <div style={{ flex:1, borderRadius:"10px 10px 0 0", overflow:"hidden", background:"#bacbff", minHeight:160 }}>
            <Image src={content.countriesImage} alt={content.countriesImageAlt} width={185} height={220} style={{ width:"100%", height:"100%", objectFit:"cover", display:"block" }} />
          </div>
        </div>

        {category === "study" ? <StudyAbroadComingSoon label={content.countriesStudyLabel} /> : <>
        <div style={{ display:"flex", flexDirection:"column", gap:8, width:235, flexShrink:0 }}>
          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
            <div
              ref={searchWrapRef}
              onClick={() => { setSearchFocused(true); searchWrapRef.current?.querySelector("input")?.focus(); }}
              style={{
                display:"flex", alignItems:"center", height:36, borderRadius:9, overflow:"hidden",
                width: searchExpanded ? "100%" : 130,
                background: searchExpanded ? "rgba(49,99,255,0.08)" : "rgba(255,255,255,0.07)",
                border: searchExpanded ? "1px solid rgba(186,203,255,0.5)" : "1px solid rgba(186,203,255,0.2)",
                padding: searchExpanded ? "0 10px" : "0 9px",
                boxShadow: searchExpanded ? "0 0 0 3px rgba(49,99,255,0.08)" : "none",
                cursor:"text",
                transition:"width .22s cubic-bezier(.4,0,.2,1), background .16s, box-shadow .16s",
              }}
            >
              <Search size={12} strokeWidth={1.8} color="white" style={{ flexShrink:0, marginRight:6, opacity: searchExpanded ? 0.6 : 0.38 }} />
              <input
                type="text"
                placeholder={searchExpanded ? "Search countries…" : "Search"}
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setHoveredCountry(null); }}
                onFocus={() => setSearchFocused(true)}
                aria-label="Search countries"
                style={{ background:"transparent", border:"none", outline:"none",
                   color:"white", fontSize:"12.5px", fontFamily:"'Inter',sans-serif", flex:1, minWidth:0 }}
              />
              {searchQuery && (
                // line 167
                <Button variant="unstyled" size="bare" onClick={e => { e.stopPropagation(); setSearchQuery(""); setHoveredCountry(null); }}
  className="ml-0.75 shrink-0 leading-none text-white/40" aria-label="Clear">
                  <X size={12} strokeWidth={2} />
                </Button>
              )}
            </div>
            {!searchExpanded && <span style={{ fontSize:10.5, color:"rgba(255,255,255,0.2)", fontFamily:"'Inter',sans-serif" }}>{allCountries.length}</span>}
          </div>

          <div style={{ overflowY:"auto", maxHeight:320, borderRadius:10, background:"rgba(255,255,255,0.03)" }}
            className="cd-scroll">
            <div style={{ display:"flex", flexDirection:"column", gap:2, padding:5 }}>

              <Link href={menuHref(content, "countries", "/countries")} onClick={onClose}
                style={{ display:"flex", alignItems:"center", justifyContent:"center", height:38, borderRadius:7, flexShrink:0, backgroundImage:"linear-gradient(156deg,#00923F 12.7%,#3163FF 87.2%)", fontSize:13, fontWeight:500, color:"white", textDecoration:"none", fontFamily:"'Inter',sans-serif", transition:"opacity .14s" }}
                onMouseEnter={e => { e.currentTarget.style.opacity = "0.85"; }}
                onMouseLeave={e => { e.currentTarget.style.opacity = "1"; }}
              >
                {content.countriesAllLabel}
              </Link>

              {filtered.length === 0 && (
                <p style={{ fontSize:12, color:"rgba(255,255,255,0.28)", textAlign:"center", padding:"14px 0", fontFamily:"'Inter',sans-serif" }}>
                  No results for &ldquo;{searchQuery}&rdquo;
                </p>
              )}

              {filtered.map(country => {
                const active = activeHoveredCountry?.id === country.id;
                const countrySlug = country.slug ?? slugify(country.name);
                return (
                  <Link className="bg-neutral-800/90"
                    key={country.id}
                    href={`/${countrySlug}`}
                    onClick={onClose}
                    onMouseEnter={() => setCountry(country)}
                    onMouseLeave={scheduleHide}
                    style={{ display:"flex", alignItems:"center", gap:10, height:42, padding:"0 10px", borderRadius:8, width:"100%", cursor:"pointer", border:"solid 1px rgba(186,203,255,0.09)", outline:"none", position:"relative", overflow:"hidden", 
                      // backgroundColor:"#f7f9ff", 

                      flexShrink:0, textAlign:"left", textDecoration:"none" }}
                  >
                    <span aria-hidden style={{ position:"absolute", inset:0, borderRadius:"inherit", pointerEvents:"none", backgroundImage:"linear-gradient(156deg,#00923F 12.7%,#3163FF 87.2%)", opacity: active ? 1 : 0, transition:"opacity .18s ease" }} />
                    <span style={{ position:"relative", zIndex:1, display:"flex", flexShrink:0 }}>
                      <FlagIcon src={country.flag} emoji={country.emoji} alt={country.name} />
                    </span>
                    <span style={{ position:"relative", zIndex:1, fontSize:13, fontWeight:500, fontFamily:"'Inter',sans-serif", whiteSpace:"nowrap", color: active ? "white" : "#f7f9ff", transition:"color .18s ease" }}>
                      {country.name}
                    </span>
                    <ChevronRight size={12} strokeWidth={1.8} color="white" style={{ marginLeft:"auto", position:"relative", zIndex:1, flexShrink:0, opacity: active ? 1 : 0, transition:"opacity .16s ease" }} />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        <div
          onMouseEnter={cancelHide}
          onMouseLeave={scheduleHide}
          style={{ flex:1, minWidth:0, borderRadius:12, background: activeHoveredCountry ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.02)", border:"1px solid rgba(186,203,255,0.09)", display:"flex", flexDirection:"column", overflow:"hidden" }}
        >
          {activeHoveredCountry ? (
            <div key={activeHoveredCountry.id} style={{ display:"flex", flexDirection:"column", height:"100%", minHeight:0, padding:"14px 13px 11px", animation:"cd-col .13s ease forwards" }}>
              <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:10 }}>
                <FlagIcon src={activeHoveredCountry.flag} emoji={activeHoveredCountry.emoji} alt={activeHoveredCountry.name} size={22} />
                <span style={{ fontSize:13, fontWeight:600, color:"white", fontFamily:"'Inter',sans-serif", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>
                  {activeHoveredCountry.name}
                </span>
              </div>
              <div style={{ height:1, background:"rgba(186,203,255,0.1)", marginBottom:8 }} />
              {/* Long lists (Russia has 35 universities) scroll inside the panel, capped like the country list, instead of stretching the dropdown past the screen. */}
              <ul style={{ listStyle:"none", margin:0, padding:0, display:"flex", flexDirection:"column", gap:1, flex:1, minHeight:0, maxHeight:320, overflowY:"auto", overscrollBehavior:"contain" }}>
                {visibleColleges.map(college => (
                  <li key={college.slug}>
                    <Link href={`/${college.slug}`} onClick={onClose}
                      style={{ display:"flex", alignItems:"center", gap:8, padding:"6px 8px", borderRadius:7, fontSize:"12.5px", color:"rgba(255,255,255,0.72)", textDecoration:"none", fontFamily:"'Inter',sans-serif", transition:"background .14s,color .14s" }}
                      onMouseEnter={e => { e.currentTarget.style.background="rgba(49,99,255,0.13)"; e.currentTarget.style.color="white"; }}
                      onMouseLeave={e => { e.currentTarget.style.background="transparent"; e.currentTarget.style.color="rgba(255,255,255,0.72)"; }}
                    >
                      <span style={{ width:4, height:4, borderRadius:"50%", background:"linear-gradient(135deg,#00923F,#3163FF)", flexShrink:0 }} />
                      {college.name}
                    </Link>
                  </li>
                ))}
                              {visibleColleges.length === 0 && <li style={{ padding:"10px 8px", fontSize:12, color:"rgba(255,255,255,0.45)" }}>{collegeLoading ? "Loading universities…" : "No active universities listed yet."}</li>}
              </ul>
              <div style={{ paddingTop:8, borderTop:"1px solid rgba(186,203,255,0.08)", marginTop:"auto" }}>
                <Link href={visibleColleges.length > 0 ? `/universities?country=${encodeURIComponent(activeHoveredCountry.slug ?? slugify(activeHoveredCountry.name))}` : `/${activeHoveredCountry.slug ?? slugify(activeHoveredCountry.name)}`} onClick={onClose}
                  style={{ display:"flex", alignItems:"center", justifyContent:"space-between", width:"100%", fontSize:"11.5px", color:"rgba(255,255,255,0.32)", textDecoration:"none", fontFamily:"'Inter',sans-serif", transition:"color .14s" }}
                  onMouseEnter={e => { e.currentTarget.style.color="rgba(255,255,255,0.7)"; }}
                  onMouseLeave={e => { e.currentTarget.style.color="rgba(255,255,255,0.32)"; }}
                >
                  <span>{visibleColleges.length > 0 ? "Explore all colleges" : "View country page"}</span>
                  <ChevronRight size={12} strokeWidth={1.5} />
                </Link>
              </div>
            </div>
          ) : (
            <div style={{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", height:"100%", gap:8, padding:20 }}>
              <Globe size={28} strokeWidth={1.2} color="white" opacity={0.2} />
              <span style={{ fontSize:"11.5px", color:"rgba(255,255,255,0.22)", fontFamily:"'Inter',sans-serif", textAlign:"center", lineHeight:1.6 }}>
                Hover a country<br/>to see colleges
              </span>
            </div>
          )}
        </div>
        </>}
      </div>
    </div>
  );
}

export interface NavLinkItem {
  label: string;
  href: string;
  dropKey: string | null;
}

/** Visible top-level links from the Navbar content (CMS or original). */
function navLinks(content: NavbarContent): NavLinkItem[] {
  return content.links
    .filter((link) => !link.hidden)
    .map(({ label, href, menu }) => ({ label, href, dropKey: menu === "none" ? null : menu }));
}

/** href of the top-level link that opens a menu (the "Overview" destination of that menu). */
const menuHref = (content: NavbarContent, menu: string, fallback: string) =>
  content.links.find((link) => link.menu === menu)?.href || fallback;

const menuLinks = (items: NavbarContent["aboutItems"]) => items.filter((item) => !item.hidden).map(({ label, href }) => ({ label, href }));

// Same destinations the desktop dropdowns use, flattened for the mobile drawer. The first entry of
// Collections, Gallery and Countries is that menu's overview page.
function mobileSubmenusFor(content: NavbarContent, builtInCountries: CountryItem[]): Record<string, { label: string; href: string }[]> {
  return {
    about:       menuLinks(content.aboutItems),
    collections: [
      { label: content.collectionsOverviewLabel, href: menuHref(content, "collections", "/collections") },
      ...menuLinks(content.collectionsItems),
    ],
    gallery: [
      { label: content.galleryOverviewLabel, href: menuHref(content, "gallery", "/gallery") },
      ...menuLinks(content.galleryItems),
    ],
    countries: [
      { label: content.countriesOverviewLabel, href: menuHref(content, "countries", "/countries") },
      ...builtInCountries.map(c => ({ label: c.name, href: `/countries/${slugify(c.name)}` })),
    ],
  };
}

function ChevronDownIcon({ size = 20, color = "white", className }: { size?: number; color?: string; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden className={className} style={{ flexShrink:0 }}>
      <path d="M5 7.5L10 12.5L15 7.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Mobile drawer country row: the name opens the country page, the arrow toggles its university list
 * (same published-universities API and ordering as the desktop mega-menu, fetched on first expand).
 */
function MobileCountryItem({ label, href, expanded, onToggle, onNavigate, pathname, databaseAvailable }: {
  label: string; href: string; expanded: boolean; onToggle: () => void; onNavigate: () => void; pathname: string; databaseAvailable: boolean;
}) {
  const slug = href.slice("/countries/".length);
  const fallback = databaseAvailable ? null : COUNTRIES_DATA.find(c => slugify(c.name) === slug)?.colleges.map(name => ({ name, slug: slugify(name) }));
  const [colleges, setColleges] = useState<{ name: string; slug: string }[] | null>(fallback ?? null);
  useEffect(() => {
    if (!expanded || colleges) return;
    let cancelled = false;
    fetch(`/api/content/countries/${encodeURIComponent(slug)}/universities`)
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload: { data?: Array<{ name: string; slug: string | null }> } | null) => {
        if (!cancelled) setColleges((payload?.data ?? []).map(u => ({ name: u.name, slug: u.slug || slugify(u.name) })));
      })
      .catch(() => { if (!cancelled) setColleges([]); });
    return () => { cancelled = true; };
  }, [colleges, expanded, slug]);
  const listId = `mobile-country-${slug}`;
  return (
    <li>
      <div className="flex min-w-0 items-center">
        <Link
          href={href}
          onClick={onNavigate}
          aria-current={pathname === href ? "page" : undefined}
          className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-2.5 pl-7 pr-2 text-[13.5px] transition-colors hover:bg-white/8 hover:text-white ${
            pathname === href || expanded ? "text-white" : "text-white/65"
          }`}
        >
          <span aria-hidden className="size-1 shrink-0 rounded-full"
            style={{ backgroundImage:"linear-gradient(135deg,#00923F,#3163FF)" }} />
          <span className="min-w-0 break-words">{label}</span>
        </Link>
        <Button
          variant="unstyled"
          size="bare"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-label={`${expanded ? "Hide" : "Show"} universities in ${label}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-white/8 hover:text-white"
        >
          <span className="inline-flex transition-transform duration-300" style={{ transform: expanded ? "rotate(180deg)" : "rotate(0deg)" }}>
            <ChevronDownIcon size={16} />
          </span>
        </Button>
      </div>
      {expanded && (
        <ul id={listId} className="nb-submenu nb-submenu-scroll mb-1 ml-9 flex flex-col border-l border-white/10">
          {colleges === null && <li className="px-3 py-2.5 text-[12.5px] text-white/45">Loading universities…</li>}
          {colleges?.length === 0 && <li className="px-3 py-2.5 text-[12.5px] text-white/45">No active universities listed yet.</li>}
          {colleges?.map(college => {
            const collegeHref = `/${college.slug}`;
            return (
              <li key={college.slug}>
                <Link
                  href={collegeHref}
                  onClick={onNavigate}
                  aria-current={pathname === collegeHref ? "page" : undefined}
                  className={`flex min-w-0 items-center rounded-lg py-2 pl-3 pr-3 text-[13px] break-words transition-colors hover:bg-white/8 hover:text-white ${
                    pathname === collegeHref ? "text-white" : "text-white/55"
                  }`}
                >
                  {college.name}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

export default function Navbar(props: NavbarProps = {}) {
  const content = resolveNavbarContent(props);
  const NAV_LINKS = navLinks(content);
  const MOBILE_SUBMENUS = mobileSubmenusFor(content, useBuiltInCountries());
  const [mobileOpen,     setMobileOpen]     = useState<boolean>(false);
  const [mobileSection,  setMobileSection]  = useState<string | null>(null);
  const [countryQuery,   setCountryQuery]   = useState<string>("");
  const [mobileCountry,  setMobileCountry]  = useState<string | null>(null);
  const [mobileCategory, setMobileCategory] = useState<CountryCategory>("mbbs");
  const [scrolled,       setScrolled]       = useState<boolean>(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const navRef                              = useRef<HTMLElement | null>(null);
  const dropTimer                           = useRef<NodeJS.Timeout | null>(null);
  // When a dropdown was last opened by hovering (mouse); a click right after the hover must not close it again.
  const hoverOpenedAt                       = useRef(0);
  const loginRef                            = useRef<HTMLDivElement | null>(null);
  const loginOpen                           = activeDropdown === "login";
  const pathname                           = usePathname();
  const { items: extraCountries, available: countriesAvailable } = usePublishedCountries();
  // mobile drawer: built-in submenus, with admin-published countries appended
  const mobileSubmenus = {
    ...MOBILE_SUBMENUS,
    countries: countriesAvailable
      ? [MOBILE_SUBMENUS.countries[0], ...extraCountries.map((country) => ({ label: country.name, href: `/countries/${country.slug ?? slugify(country.name)}` }))]
      : MOBILE_SUBMENUS.countries,
  };

  const openDrop   = (name: string, at = 0) => { if (dropTimer.current) clearTimeout(dropTimer.current); hoverOpenedAt.current = at; setActiveDropdown(name); };
  const closeDrop  = ()             => { dropTimer.current = setTimeout(() => setActiveDropdown(null), 150); };
  const keepDrop   = ()             => { if (dropTimer.current) clearTimeout(dropTimer.current); };

  const closeMobile = () => { setMobileOpen(false); setMobileSection(null); setCountryQuery(""); };

  // Section matching the current route, auto-expanded when the drawer opens.
  const sectionForPath = NAV_LINKS.find(
    ({ href, dropKey }) => dropKey && (pathname === href || pathname.startsWith(`${href}/`)),
  )?.dropKey ?? null;

  // When this Navbar marked itself interactive (effect below); until then +Infinity. A click whose event time is
  // earlier was made while the page was still loading: React may replay it after hydration and the layout script
  // may also have recorded it. Such a click only ever opens the drawer, so one early tap is never handled as
  // open-then-close and two early taps cannot cancel each other out.
  const readyAt = useRef(Number.POSITIVE_INFINITY);

  const toggleMobile = (event: MouseEvent) => {
    if (mobileOpen) {
      if (event.timeStamp >= readyAt.current) closeMobile();
    } else {
      setMobileOpen(true);
      setMobileSection(sectionForPath);
      setMobileCountry(null);
      setMobileCategory("mbbs");
    }
  };

  useEffect(() => () => { if (dropTimer.current) clearTimeout(dropTimer.current); }, []);

  // Login menu: a tap or click outside it closes it (touch screens have no mouse-leave).
  useEffect(() => {
    if (!loginOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!loginRef.current?.contains(event.target as Node)) setActiveDropdown(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [loginOpen]);

  // Route change: close the menus. Not on the first render: there is nothing to reset yet, and a reset scheduled
  // at hydration would close a drawer that an early tap had just opened.
  const lastPathname = useRef(pathname);
  useEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    const timer = setTimeout(() => {
      setActiveDropdown(null);
      setMobileOpen(false);
      setMobileSection(null);
      setCountryQuery("");
    }, 0);
    return () => clearTimeout(timer);
  }, [pathname]);

  // A tap on the menu button made before this component was hydrated (recorded by the small script in
  // app/(site)/layout.tsx) is not lost: the drawer opens as soon as the Navbar is interactive. It only ever
  // opens (never toggles), so the same tap also replayed by React (see readyAt) still ends with an open drawer.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.navReady = "1";
    if (readyAt.current === Number.POSITIVE_INFINITY) readyAt.current = performance.now();
    if (root.dataset.navPending !== "1") return;
    delete root.dataset.navPending;
    const timer = setTimeout(() => { setMobileOpen(true); setMobileSection(sectionForPath); }, 0);
    return () => clearTimeout(timer);
    // The flag is removed on first use, so later runs (route changes) do nothing.
  }, [sectionForPath]);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", fn, { passive:true });
    return () => window.removeEventListener("scroll", fn);
  }, []);

  // Mobile drawer: lock page scroll, close on Escape and when the viewport grows past `lg`.
  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMobileOpen(false);
      setMobileSection(null);
      setCountryQuery("");
    };
    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const onBreakpointChange = () => {
      if (!desktopQuery.matches) return;
      setMobileOpen(false);
      setMobileSection(null);
      setCountryQuery("");
    };

    window.addEventListener("keydown", onKeyDown);
    desktopQuery.addEventListener("change", onBreakpointChange);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      desktopQuery.removeEventListener("change", onBreakpointChange);
    };
  }, [mobileOpen]);

  return (
    <>
      <style>{`
        .nb-link { position:relative; transition:color 0.2s ease; }
        .nb-link::after {
          content:''; position:absolute; bottom:2px; left:50%;
          transform:translateX(-50%) scaleX(0);
          width:60%; height:1.5px;
          background:linear-gradient(90deg,#00923F,#3163FF);
          border-radius:2px; transition:transform 0.25s ease; transform-origin:center;
        }
        .nb-link:hover::after { transform:translateX(-50%) scaleX(1); }
        .nb-link:hover { color:rgba(186,203,255,1); }

        @keyframes np-in {
          from { opacity:0; transform:translateX(-50%) translateY(-6px); }
          to   { opacity:1; transform:translateX(-50%) translateY(0); }
        }
        @keyframes cd-col {
          from { opacity:0; transform:translateX(5px); }
          to   { opacity:1; transform:translateX(0); }
        }

        /* Countries list — same behaviour as the page scrollbar:
           thin on desktop, thinner on smaller screens, hidden on mobile. */
        .cd-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(49,99,255,0.22) transparent;
        }
        .cd-scroll::-webkit-scrollbar       { width:3px; height:3px; }
        .cd-scroll::-webkit-scrollbar-track { background:transparent; }
        .cd-scroll::-webkit-scrollbar-thumb { background:rgba(49,99,255,0.22); border-radius:99px; }
        @media (max-width: 1280px) {
          .cd-scroll::-webkit-scrollbar { width:2px; height:2px; }
        }
        @media (max-width: 767px) {
          .cd-scroll {
            scrollbar-width: none;
            -ms-overflow-style: none;
          }
          .cd-scroll::-webkit-scrollbar { width:0; height:0; display:none; }
        }

        .nd-item:hover .nd-grad { opacity:1 !important; }
        .nd-item:hover { border-color:transparent !important; }

        .nb-login { transition:background-color 0.2s ease,box-shadow 0.2s ease; }
        .nb-login:hover { background-color:rgba(255,255,255,0.8); box-shadow:0 0 0 1px rgba(255,255,255,0.3); }
        .nb-login:active { transform:scale(0.97); }

        .nb-contact { transition:opacity 0.2s ease,transform 0.15s ease,box-shadow 0.2s ease; }
        .nb-contact:hover { opacity:0.88; transform:translateY(-1px); box-shadow:0 6px 20px rgba(49,99,255,0.4); }
        .nb-contact:active { transform:scale(0.97); }

        @keyframes nbMobileIn {
          0%   { opacity:0; transform:translateY(-8px); }
          100% { opacity:1; transform:translateY(0); }
        }
        .nb-mobile-menu { animation:nbMobileIn 0.22s cubic-bezier(0.22,1,0.36,1) forwards; }
        /* Mobile drawer + mobile country list: scrollbar hidden (still scrolls) */
        .nb-mobile-menu,
        .nb-submenu-scroll {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .nb-mobile-menu::-webkit-scrollbar,
        .nb-submenu-scroll::-webkit-scrollbar { width:0; height:0; display:none; }

        .nb-bar {
          position:absolute; left:0;
          width:24px; height:2px;
          border-radius:2px;
          background:#fff;
          transform-origin:center;
          transition:transform 0.3s cubic-bezier(0.22,1,0.36,1), opacity 0.2s ease;
        }

        @keyframes nbSubmenuIn {
          from { opacity:0; transform:translateY(-4px); }
          to   { opacity:1; transform:translateY(0); }
        }
        .nb-submenu { animation:nbSubmenuIn 0.18s ease forwards; }
        .nb-soon { animation:nbSubmenuIn 0.32s ease both; }
        @media (prefers-reduced-motion: reduce) { .nb-soon { animation:none; } }
        .nb-submenu-scroll {
          max-height: 264px;
          overflow-y: auto;
          overscroll-behavior: contain;
        }
        @media (max-height: 760px) {
          .nb-submenu-scroll { max-height: 170px; }
        }

        /* Figma 1920 artboard: the pill is 1720px wide with 100px side margins (5.21%). Applied from xl
           (narrower desktops need the full width for the links). The CMS preview stage keeps 20px. */
        @media (min-width: 1280px) {
          .nb-header { padding-left:5.21%; padding-right:5.21%; }
          [data-navbar-preview-stage] .nb-header { padding-left:20px; padding-right:20px; }
        }
      `}</style>

      <header
        className="nb-header fixed top-0 left-0 right-0 z-50 px-4 sm:px-5"
        style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", overflow:"visible" }}
      >
        <nav
          ref={navRef}
          className="relative z-10 flex items-center justify-between w-full max-w-[1720px] mx-auto mt-2 gap-2"
          style={{
            height:          "clamp(64px,5.21vw,100px)",
            borderRadius:    "clamp(40px,5.73vw,110px)",
            backgroundColor: scrolled ? "rgba(0,0,0,0.1)" : "rgba(0,0,0,0.2)",
            borderBottom:    "1px solid rgba(186,203,255,0.4)",
            backdropFilter:  "blur(40px) saturate(2.4)",
            WebkitBackdropFilter: "blur(20px) saturate(1.4)",
            boxShadow:       scrolled ? "0 8px 32px rgba(0,0,0,0.3)" : "none",
            transition:      "background-color 0.3s ease,box-shadow 0.3s ease",
            padding:         "0 clamp(20px,1.82vw,35px)",
            overflow:        "visible",
          }}
        >
          <Link href="/" className="flex items-center shrink-0 min-w-0" aria-label="Study Palace Hub home">
            <Image src={content.logo} alt={content.logoAlt} width={221} height={46}
              style={{ height:"clamp(30px,2.4vw,46px)", width:"auto", maxWidth:"100%", objectFit:"contain" }} priority />
          </Link>

          <ul className="hidden lg:flex items-center" style={{ gap:"clamp(4px,0.42vw,8px)", overflow:"visible" }} role="navigation">
            {NAV_LINKS.map(({ label, href, dropKey }, index) => {
              const isOpen = activeDropdown === dropKey;
              return (
                <li key={`${index}-${label}`} className="relative" style={{ overflow:"visible" }}
                  onMouseEnter={dropKey ? (event) => openDrop(dropKey, event.timeStamp) : undefined}
                  onMouseLeave={dropKey ? closeDrop : undefined}
                >
                  {dropKey ? (
                    <>
                      <Button
                        onClick={(event) => { if (dropTimer.current) clearTimeout(dropTimer.current);
                          // Hover already opened it: a mouse click shortly after keeps it open instead of toggling it
                          // shut (keyboard activation has detail 0 and still toggles, as do later clicks and touch).
                          if (isOpen && event.detail > 0 && event.timeStamp - hoverOpenedAt.current < 1000) return;
                          setActiveDropdown(isOpen ? null : dropKey); }}
                          variant="nav"
                        style={{ fontSize:"clamp(13px,0.83vw,16px)", lineHeight:"20px", padding:"8px clamp(8px,0.63vw,12px)", gap:4, whiteSpace:"nowrap", fontFamily:"'Plus Jakarta Sans',sans-serif", color: isOpen ? "rgba(186,203,255,1)" : "white" }}
                        aria-haspopup="true" aria-expanded={isOpen}
                      >
                        {label}
                        <ChevronDownIcon size={20} color={isOpen ? "rgba(186,203,255,1)" : "white"} />
                      </Button>

                      {isOpen && dropKey === "about" && (
                        <MenuDropdown onClose={() => setActiveDropdown(null)} onEnter={keepDrop} onLeave={closeDrop} imageSrc={content.aboutImage} imageAlt={content.aboutImageAlt} items={content.aboutItems.filter((item) => !item.hidden)} />
                      )}
                      {isOpen && dropKey === "collections" && (
                        <MenuDropdown onClose={() => setActiveDropdown(null)} onEnter={keepDrop} onLeave={closeDrop} imageSrc={content.collectionsImage} imageAlt={content.collectionsImageAlt} items={content.collectionsItems.filter((item) => !item.hidden)} />
                      )}
                      {isOpen && dropKey === "countries" && (
                        <CountriesPanel onClose={() => setActiveDropdown(null)} onEnter={keepDrop} onLeave={closeDrop} extra={extraCountries} databaseAvailable={countriesAvailable} content={content} />
                      )}
                      {isOpen && dropKey === "gallery" && (
                        <MenuDropdown onClose={() => setActiveDropdown(null)} onEnter={keepDrop} onLeave={closeDrop} imageSrc={content.galleryImage} imageAlt={content.galleryImageAlt} items={content.galleryItems.filter((item) => !item.hidden)} />
                      )}
                    </>
                  ) : (
                    <Link href={href} className="nb-link flex items-center text-white font-medium"
                      style={{ fontSize:"clamp(13px,0.83vw,16px)", lineHeight:"20px", padding:"8px clamp(8px,0.63vw,12px)", gap:4, whiteSpace:"nowrap" }}>
                      {label}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="hidden lg:flex items-center" style={{ gap:12, flexShrink:0 }}>
            <div ref={loginRef} className="relative" style={{ overflow:"visible" }}
              onMouseEnter={(event) => openDrop("login", event.timeStamp)} onMouseLeave={closeDrop}
              onKeyDown={(event) => { if (event.key === "Escape") setActiveDropdown(null); }}
              onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) closeDrop(); }}
            >
              <button type="button" className="nb-login flex items-center justify-center gap-1 text-white font-semibold border border-white"
                onClick={(event) => { if (dropTimer.current) clearTimeout(dropTimer.current);
                  // Same click-after-hover rule as the nav dropdowns above.
                  if (loginOpen && event.detail > 0 && event.timeStamp - hoverOpenedAt.current < 1000) return;
                  setActiveDropdown(loginOpen ? null : "login"); }}
                aria-haspopup="true" aria-expanded={loginOpen}
                style={{ height:"clamp(36px,2.19vw,42px)", width:"clamp(100px,6.25vw,120px)", borderRadius:"60px", fontSize:"clamp(12px,0.73vw,14px)", background:"transparent", cursor:"pointer", whiteSpace:"nowrap", textDecoration:"none" }}>
                {content.loginLabel} <ChevronDownIcon size={18} />
              </button>
              {loginOpen && (
                <div className={bgColor} onMouseEnter={keepDrop} onMouseLeave={closeDrop}
                  style={{ position:"absolute", top:"calc(100% + 10px)", left:"50%", transform:"translateX(-50%)", zIndex:9999, minWidth:180,
                    backdropFilter:"blur(24px) saturate(1.5)", WebkitBackdropFilter:"blur(24px) saturate(1.5)", borderRadius:14,
                    border:"1px solid rgba(186,203,255,0.14)", boxShadow:"0 20px 50px -8px rgba(0,0,0,0.7)", padding:8,
                    animation:"np-in 0.16s ease forwards", display:"flex", flexDirection:"column", gap:2 }}>
                  <Link href={NAVBAR_LOGIN_HREF} onClick={() => setActiveDropdown(null)}
                    className="rounded-lg px-3 py-2.5 text-[14px] font-medium text-white/80 transition-colors hover:bg-white/8 hover:text-white"
                    style={{ textDecoration:"none", whiteSpace:"nowrap" }}>Admin Login</Link>
                  <a href={STUDENT_LOGIN_HREF} onClick={() => setActiveDropdown(null)}
                    className="rounded-lg px-3 py-2.5 text-[14px] font-medium text-white/80 transition-colors hover:bg-white/8 hover:text-white"
                    style={{ textDecoration:"none", whiteSpace:"nowrap" }}>Student Login</a>
                </div>
              )}
            </div>
            {!content.contactHidden && <Link href={content.contactHref} className="nb-contact flex items-center justify-center text-white font-semibold"
              style={{ height:"clamp(36px,2.19vw,42px)", width:"clamp(100px,6.25vw,120px)", borderRadius:"60px", fontSize:"clamp(12px,0.73vw,14px)", backgroundImage:"linear-gradient(134deg,#00923F 12.7%,#3163FF 87.2%)", border:"none", cursor:"pointer", whiteSpace:"nowrap", textDecoration:"none" }}>
              {content.contactLabel}
            </Link>}
          </div>

          <Button
            variant="unstyled"
            size="bare"
            className="relative z-10 -mr-1 flex size-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/10 active:bg-white/15 lg:hidden"
            onClick={toggleMobile}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls={mobileOpen ? "mobile-nav-menu" : undefined}
          >
            <span aria-hidden className="relative block" style={{ width:24, height:16 }}>
              <span className="nb-bar" style={{ top:0,  transform: mobileOpen ? "translateY(7px) rotate(45deg)"  : "none" }} />
              <span className="nb-bar" style={{ top:7,  opacity: mobileOpen ? 0 : 1, transform: mobileOpen ? "scaleX(0.2)" : "none" }} />
              <span className="nb-bar" style={{ top:14, transform: mobileOpen ? "translateY(-7px) rotate(-45deg)" : "none" }} />
            </span>
          </Button>
        </nav>

        {mobileOpen && (
          <>
            <div
              className="fixed inset-0 -z-10 bg-black/55 lg:hidden"
              onClick={closeMobile}
              aria-hidden
            />

            <div
              id="mobile-nav-menu"
              className="nb-mobile-menu relative z-10 mt-2 flex flex-col overflow-x-hidden overflow-y-auto lg:hidden"
              style={{
                maxHeight:            "calc(100dvh - 88px)",
                overscrollBehavior:   "contain",
                borderRadius:         20,
                padding:              "8px 12px 14px",
                backgroundColor:      "rgba(0,10,40,0.94)",
                backdropFilter:       "blur(24px) saturate(1.4)",
                WebkitBackdropFilter: "blur(24px) saturate(1.4)",
                border:               "1px solid rgba(186,203,255,0.2)",
                boxShadow:            "0 16px 40px rgba(0,0,0,0.5)",
                fontFamily:           "'Plus Jakarta Sans',sans-serif",
              }}
            >
              <ul className="flex flex-col" role="navigation" aria-label="Mobile navigation">
                {NAV_LINKS.map(({ label, href, dropKey }, index) => {
                  const submenu     = dropKey ? mobileSubmenus[dropKey as keyof typeof mobileSubmenus] : undefined;
                  const sectionOpen = !!dropKey && mobileSection === dropKey;
                  const active      = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

                  // Countries get an inline search (same idea as the desktop mega-menu).
                  const isCountries = dropKey === "countries";
                  const countryTerm = isCountries ? countryQuery.trim().toLowerCase() : "";
                  const countryMatches = isCountries
                    ? (submenu ?? []).slice(1).filter(item => item.label.toLowerCase().includes(countryTerm))
                    : [];
                  const visibleItems = isCountries
                    ? (submenu ?? []).slice(0, 1).concat(countryMatches)
                    : submenu;

                  return (
                    <li key={`${index}-${label}`} className="border-b border-white/8 last:border-b-0">
                      {submenu ? (
                        <Button
                          variant="unstyled"
                          size="bare"
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-3 text-left text-[15px] font-medium transition-colors hover:bg-white/10 ${
                            sectionOpen ? "text-white" : "text-white/85 hover:text-white"
                          }`}
                          onClick={() => {
                            setMobileSection(section => (section === dropKey ? null : dropKey));
                            setMobileCountry(null);
                            if (dropKey !== "countries" || mobileSection === "countries") setCountryQuery("");
                          }}
                          aria-expanded={sectionOpen}
                          aria-controls={`mobile-section-${dropKey}`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            {(active || sectionOpen) && (
                              <span aria-hidden className="size-1.5 shrink-0 rounded-full"
                                style={{ backgroundImage:"linear-gradient(135deg,#00923F,#3163FF)" }} />
                            )}
                            {label}
                          </span>
                          <span className="inline-flex shrink-0 text-white/60 transition-transform duration-300"
                            style={{ transform: sectionOpen ? "rotate(180deg)" : "rotate(0deg)" }}>
                            <ChevronDownIcon size={18} />
                          </span>
                        </Button>
                      ) : (
                        <Link
                          href={href}
                          onClick={closeMobile}
                          aria-current={active ? "page" : undefined}
                          className={`flex min-w-0 items-center gap-2.5 rounded-lg px-3 py-3 text-[15px] font-medium transition-colors hover:bg-white/10 ${
                            active ? "text-white" : "text-white/85 hover:text-white"
                          }`}
                        >
                          {active && (
                            <span aria-hidden className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundImage:"linear-gradient(135deg,#00923F,#3163FF)" }} />
                          )}
                          {label}
                        </Link>
                      )}

                      {submenu && sectionOpen && (
                        <>
                          {isCountries && (
                            <div className="grid grid-cols-1 gap-2 pb-2 min-[375px]:grid-cols-2">
                              <CategoryButton icon={GraduationCap} label={content.countriesStudyLabel} active={mobileCategory === "study"} onClick={() => setMobileCategory("study")} />
                              <CategoryButton icon={Stethoscope} label={content.countriesMbbsLabel} active={mobileCategory === "mbbs"} onClick={() => setMobileCategory("mbbs")} />
                            </div>
                          )}
                          {isCountries && mobileCategory === "study" ? (
                            <div id={`mobile-section-${dropKey}`} className="mb-3 flex">
                              <StudyAbroadComingSoon label={content.countriesStudyLabel} />
                            </div>
                          ) : <>
                          {dropKey === "countries" && (
                            <div className="pb-2">
                              <div className="flex h-11 items-center gap-2 rounded-[10px] border border-white/15 bg-white/7 px-3 transition-colors focus-within:border-brand-sky/50 focus-within:bg-white/10">
                                <Search size={15} strokeWidth={1.8} color="white" className="shrink-0 opacity-55" />
                                <input
                                  type="text"
                                  value={countryQuery}
                                  onChange={e => setCountryQuery(e.target.value)}
                                  placeholder="Search countries…"
                                  aria-label="Search countries"
                                  autoComplete="off"
                                  spellCheck={false}
                                  className="min-w-0 flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-white/35"
                                />
                                {countryQuery && (
                                  <Button
                                    variant="unstyled"
                                    size="bare"
                                    onClick={() => setCountryQuery("")}
                                    aria-label="Clear country search"
                                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/10 hover:text-white"
                                  >
                                    <X size={13} strokeWidth={2} />
                                  </Button>
                                )}
                              </div>
                            </div>
                          )}

                          <ul
                            id={`mobile-section-${dropKey}`}
                            className={`nb-submenu mb-2 flex flex-col ${isCountries ? "" : "nb-submenu-scroll"}`}
                          >
                            {visibleItems && visibleItems.length > 0 ? (
                              <>
                                {visibleItems.map((item, itemIndex) => isCountries && itemIndex > 0 ? (
                                  <MobileCountryItem
                                    key={`${countriesAvailable}-${item.href}`}
                                    label={item.label}
                                    href={item.href}
                                    expanded={mobileCountry === item.href}
                                    onToggle={() => setMobileCountry(current => (current === item.href ? null : item.href))}
                                    onNavigate={closeMobile}
                                    pathname={pathname}
                                    databaseAvailable={countriesAvailable}
                                  />
                                ) : (
                                  <li key={item.href}>
                                    <Link
                                      href={item.href}
                                      onClick={closeMobile}
                                      aria-current={pathname === item.href ? "page" : undefined}
                                      className={`flex items-center gap-2.5 rounded-lg py-2.5 pl-7 pr-3 text-[13.5px] transition-colors hover:bg-white/8 hover:text-white ${
                                        pathname === item.href ? "text-white" : "text-white/65"
                                      }`}
                                    >
                                      <span aria-hidden className="size-1 shrink-0 rounded-full"
                                        style={{ backgroundImage:"linear-gradient(135deg,#00923F,#3163FF)" }} />
                                      {item.label}
                                    </Link>
                                  </li>
                                ))}
                                {isCountries && countryTerm && countryMatches.length === 0 && (
                                  <li className="px-3 py-3 text-center text-[12.5px] text-white/35">
                                    No results for &ldquo;{countryQuery.trim()}&rdquo;
                                  </li>
                                )}
                              </>
                            ) : (
                              <li className="px-3 py-4 text-center text-[12.5px] text-white/35">
                                No results for &ldquo;{countryQuery.trim()}&rdquo;
                              </li>
                            )}
                          </ul>
                          </>}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>

              <div className="mt-3 flex gap-3 pt-3" style={{ borderTop:"1px solid rgba(255,255,255,0.1)" }}>
                <button type="button" onClick={() => setMobileSection(mobileSection === "login" ? null : "login")}
                  aria-expanded={mobileSection === "login"} aria-controls={mobileSection === "login" ? "mobile-section-login" : undefined}
                  className="flex h-10 flex-1 items-center justify-center gap-1 rounded-full border border-white text-sm font-semibold text-white transition-colors hover:bg-white/10"
                  style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", textDecoration:"none" }}>
                  {content.loginLabel} <ChevronDownIcon size={16} />
                </button>
                {!content.contactHidden && <Link href={content.contactHref} onClick={closeMobile}
                  className="flex h-10 flex-1 items-center justify-center rounded-full text-sm font-semibold text-white transition-opacity hover:opacity-90"
                  style={{ backgroundImage:"linear-gradient(134deg,#00923F 12.7%,#3163FF 87.2%)", fontFamily:"'Plus Jakarta Sans',sans-serif", textDecoration:"none" }}>
                  {content.contactLabel}
                </Link>}
              </div>
              {mobileSection === "login" && (
                <ul id="mobile-section-login" className="nb-submenu mt-2 flex flex-col">
                  {[{ label:"Admin Login", href:NAVBAR_LOGIN_HREF, external:false }, { label:"Student Login", href:STUDENT_LOGIN_HREF, external:true }].map(item => {
                    const className = "flex items-center gap-2.5 rounded-lg py-2.5 pl-7 pr-3 text-[13.5px] text-white/65 transition-colors hover:bg-white/8 hover:text-white";
                    const dot = <span aria-hidden className="size-1 shrink-0 rounded-full" style={{ backgroundImage:"linear-gradient(135deg,#00923F,#3163FF)" }} />;
                    return (
                      <li key={item.label}>
                        {item.external
                          ? <a href={item.href} onClick={closeMobile} className={className}>{dot}{item.label}</a>
                          : <Link href={item.href} onClick={closeMobile} className={className}>{dot}{item.label}</Link>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </header>
    </>
  );
}




