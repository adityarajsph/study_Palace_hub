"use client";

import type { StaticImageData } from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import OptionalImage from "@/components/ui/OptionalImage";
import img from "@/public/contact-us/chairs.jpg";
import { leadErrorText, useLeadSubmit } from "@/components/leads/useLeadSubmit";
// ── Data ───────────────────────────────────────────────────────────────────────
const BRANCHES = [
  "Delhi (Head Office)", "Bangalore", "Mumbai", "Chennai", "Hyderabad",
  "Pune", "Kolkata", "Ahmedabad", "Jaipur", "Lucknow",
];

// Form inputs (names/types drive the form state; placeholders come from the editable content).
const FIELDS = [
  [{ k: "firstName" }, { k: "lastName" }],
  [{ k: "phone", type: "tel" }],
  [{ k: "email", type: "email" }],
  [{ k: "city" }, { k: "state" }],
] as const;

const EMPTY_FORM = {
  firstName: "", lastName: "", phone: "", email: "",
  city: "", state: "", branch: "", message: "",
};

export type ContactOffice = {
  title: string;
  address: string;
  /** Flag stripe colours, top to bottom (CSS colours). */
  flag: string[];
  /** Draws the Ashoka Chakra ring on the middle stripe. */
  chakra: boolean;
};
export type ContactLink = { href: string; icon: string | StaticImageData; text: string };
export type ContactSocial = { label: string; handle: string; href: string; icon: string | StaticImageData };

const OFFICES: ContactOffice[] = [
  {
    title: "Head Office - India",
    flag: ["#FF9933", "#fff", "#138808"],
    chakra: true,
    address:
      "Office No. 806, 8th floor, KLJ Tower North, Netaji Subhash Place, Pitampura, New Delhi - 110034, India",
  },
  {
    title: "International Office - Russia",
    flag: ["#fff", "#0039A6", "#D52B1E"],
    chakra: false,
    address: "Office No - 831, Proletarskaya -150/4, Samara, Russia - 443001",
  },
];

const CONTACTS: ContactLink[] = [
  { href: "tel:+919971944622", icon: "/home/footer-phone.svg", text: "+91-9971944622" },
  { href: "mailto:contact@studypalacehub.com", icon: "/home/footer-mail.svg", text: "contact@studypalacehub.com" },
];

const SOCIALS: ContactSocial[] = [
  { label: "Facebook", handle: "studypalacehub0", href: "https://www.facebook.com/studypalacehub0", icon: "/home/footer-facebook.svg" },
  { label: "Instagram", handle: "studypalacehub.official", href: "https://www.instagram.com/studypalacehub.official", icon: "/home/footer-instagram.svg" },
  { label: "LinkedIn", handle: "study-palace-hub", href: "https://www.linkedin.com/company/study-palace-hub", icon: "/home/footer-linkedin.svg" },
  { label: "Pinterest", handle: "Studypalacehub12", href: "https://www.pinterest.com/studypalacehub12", icon: "/home/footer-pinterest.svg" },
  { label: "YouTube", handle: "@Studypalacehub", href: "https://www.youtube.com/@Studypalacehub", icon: "/home/footer-youtube.svg" },
];

/**
 * Original contact page content; every key is also an optional prop (CMS-editable). Only the
 * presentation is editable — the form's fields, state and submission are unchanged.
 * Heading = "<headingLine1Bold> <headingLine1Italic>" <br/> "<headingLine2Italic> <headingLine2Bold>".
 */
export const DEFAULT_CONTENT = {
  headingLine1Bold: "We'd love to",
  headingLine1Italic: "hear from you,",
  headingLine2Italic: "Don't hesitate",
  headingLine2Bold: "to contact us.",
  firstNamePlaceholder: "First Name*",
  lastNamePlaceholder: "Last Name*",
  phonePlaceholder: "Phone Number*",
  emailPlaceholder: "Email Address*",
  cityPlaceholder: "City*",
  statePlaceholder: "State*",
  branchLabel: "Nearest Branch",
  branchPlaceholder: "NEAREST BRANCH",
  /** Options of the "Nearest Branch" dropdown. */
  branches: BRANCHES,
  messageLabel: "Details",
  messagePlaceholder: "Write Your Message here",
  submitLabel: "Submit Now",
  successTitle: "Message Sent!",
  successText: "Thank you for reaching out. Our team will get back to you within 24 hours.",
  /** Button on the success card (resets the form). */
  successButtonLabel: "Submit",
  illustrationImage: "/contact-hand-illustration.png" as string | StaticImageData,
  illustrationImageAlt: "3D hand holding mail envelope with phone and globe icons",
  offices: OFFICES,
  /** Decorative icons in the top-right corner of every office card. */
  officeRouteIcon: "/svg/contact-us-route.svg" as string | StaticImageData,
  officeLocationIcon: "/svg/contact-us-location.svg" as string | StaticImageData,
  contactsHeading: "Reach us through",
  /** Phone / email links (empty href = shown without a link). */
  contacts: CONTACTS,
  socialsHeading: "Social Networks",
  /** Social profiles (empty href = shown without a link). */
  socials: SOCIALS,
  ctaEyebrow: "Study Palace Hub",
  ctaTitle: "Book Your FREE Counselling Session Today!",
  ctaLabel: "REGISTER NOW",
  /** Same-page link scrolls to the top instead of navigating. Empty = no link. */
  ctaHref: "/contact-us",
  ctaBackgroundImage: "/home/enroll-bg-pattern.png" as string | StaticImageData,
  ctaImage: img as string | StaticImageData,
  ctaImageAlt: "Lecture hall with rows of chairs",
};

type ContactSectionProps = Partial<typeof DEFAULT_CONTENT>;

// ── Shared classes ─────────────────────────────────────────────────────────────
const pad = "w-full px-5 sm:px-10 lg:px-16 xl:px-20";
const card = "rounded-3xl border border-white/60 bg-white p-7 shadow-sm";
const gradient = "bg-linear-to-r from-brand-green to-brand-blue";
const fieldCls =
  "w-full rounded-xl border border-[#d9dbde] bg-white px-5 text-sm font-medium outline-none transition-all placeholder:text-[#8fa3bf] focus:border-brand-blue focus:ring-2 focus:ring-blue-100";
const inputCls = `${fieldCls} h-10 text-[#1a2c4e]`;
const ctaClass =
  "relative inline-flex items-center gap-3 border border-white/60 px-10 py-3.5 text-sm font-semibold uppercase tracking-widest text-white transition-all duration-300 hover:bg-white hover:text-[#022e78]";

// ── Small components ───────────────────────────────────────────────────────────
const Label = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs font-bold uppercase tracking-widest text-[#0f2557]">{children}</p>
);

const Arrow = ({ className = "size-4.5" }) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
    <path
      d="M5 12H19M19 12L13 6M19 12L13 18"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const Flag = ({ colors, chakra, label }: { colors: string[]; chakra: boolean; label: string }) => (
  <div className="mb-5 flex flex-col gap-0.5" aria-label={label}>
    {colors.map((c, i) => (
      <div
        key={c}
        className={`relative h-1.25 w-10 rounded-sm ${c === "#fff" ? "border border-gray-200" : ""}`}
        style={{ background: c }}
      >
        {chakra && i === 1 && (
          <span className="absolute inset-0 m-auto size-2 rounded-full border border-[#000080]" />
        )}
      </div>
    ))}
  </div>
);

// ── Page ───────────────────────────────────────────────────────────────────────
export default function ContactSection({
  headingLine1Bold = DEFAULT_CONTENT.headingLine1Bold,
  headingLine1Italic = DEFAULT_CONTENT.headingLine1Italic,
  headingLine2Italic = DEFAULT_CONTENT.headingLine2Italic,
  headingLine2Bold = DEFAULT_CONTENT.headingLine2Bold,
  firstNamePlaceholder = DEFAULT_CONTENT.firstNamePlaceholder,
  lastNamePlaceholder = DEFAULT_CONTENT.lastNamePlaceholder,
  phonePlaceholder = DEFAULT_CONTENT.phonePlaceholder,
  emailPlaceholder = DEFAULT_CONTENT.emailPlaceholder,
  cityPlaceholder = DEFAULT_CONTENT.cityPlaceholder,
  statePlaceholder = DEFAULT_CONTENT.statePlaceholder,
  branchLabel = DEFAULT_CONTENT.branchLabel,
  branchPlaceholder = DEFAULT_CONTENT.branchPlaceholder,
  branches = DEFAULT_CONTENT.branches,
  messageLabel = DEFAULT_CONTENT.messageLabel,
  messagePlaceholder = DEFAULT_CONTENT.messagePlaceholder,
  submitLabel = DEFAULT_CONTENT.submitLabel,
  successTitle = DEFAULT_CONTENT.successTitle,
  successText = DEFAULT_CONTENT.successText,
  successButtonLabel = DEFAULT_CONTENT.successButtonLabel,
  illustrationImage = DEFAULT_CONTENT.illustrationImage,
  illustrationImageAlt = DEFAULT_CONTENT.illustrationImageAlt,
  offices = DEFAULT_CONTENT.offices,
  officeRouteIcon = DEFAULT_CONTENT.officeRouteIcon,
  officeLocationIcon = DEFAULT_CONTENT.officeLocationIcon,
  contactsHeading = DEFAULT_CONTENT.contactsHeading,
  contacts = DEFAULT_CONTENT.contacts,
  socialsHeading = DEFAULT_CONTENT.socialsHeading,
  socials = DEFAULT_CONTENT.socials,
  ctaEyebrow = DEFAULT_CONTENT.ctaEyebrow,
  ctaTitle = DEFAULT_CONTENT.ctaTitle,
  ctaLabel = DEFAULT_CONTENT.ctaLabel,
  ctaHref = DEFAULT_CONTENT.ctaHref,
  ctaBackgroundImage = DEFAULT_CONTENT.ctaBackgroundImage,
  ctaImage = DEFAULT_CONTENT.ctaImage,
  ctaImageAlt = DEFAULT_CONTENT.ctaImageAlt,
}: ContactSectionProps = {}) {
  const placeholders = {
    firstName: firstNamePlaceholder,
    lastName: lastNamePlaceholder,
    phone: phonePlaceholder,
    email: emailPlaceholder,
    city: cityPlaceholder,
    state: statePlaceholder,
  };

  const [form, setForm] = useState(EMPTY_FORM);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const { submit, submitting: loading } = useLeadSubmit("contact");

  const onChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  // Stored as a lead (Admin › Lead Management) and emailed to the configured address.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const result = await submit(form);
    if (result.ok) setSubmitted(true);
    else setError(leadErrorText(result));
  };

  const reset = () => {
    setSubmitted(false);
    setError("");
    setForm(EMPTY_FORM);
  };

  return (
    <div className="w-full bg-linear-to-br from-[#e8f5f0] via-[#e4eef9] to-[#dce9f7] font-['Inter','DM_Sans',sans-serif]">

      {/* ── Section 1: Form + Illustration ── */}
      <section className={`${pad} pb-22 pt-26`}>
        <div className="mx-auto flex max-w-350 flex-col items-center gap-12 lg:flex-row lg:gap-12">
          <div className="flex w-full min-w-0 flex-col gap-6 lg:max-w-130 lg:shrink-0">
            <h2
              className={`w-fit bg-clip-text text-[clamp(24px,2.6vw,40px)] leading-tight text-transparent ${gradient}`}
            >
              <span className="font-bold">{`${headingLine1Bold} `}</span>
              <span className="italic">{headingLine1Italic}</span>
              <br />
              <span className="italic">{`${headingLine2Italic} `}</span>
              <span className="font-bold">{headingLine2Bold}</span>
            </h2>

            {submitted ? (
              <div className="flex flex-col items-center gap-4 rounded-3xl bg-white px-8 py-12 text-center shadow-md">
                <svg viewBox="0 0 56 56" fill="none" aria-hidden className="size-14">
                  <circle cx="28" cy="28" r="28" fill="#e8f5f0" />
                  <path d="M16 28l9 9L40 19" stroke="#00923F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <h3 className="text-xl font-bold text-[#0f2557]">{successTitle}</h3>
                <p className="max-w-xs text-sm text-[#536782]">
                  {successText}
                </p>
               
                <Button onClick={reset} size="bare"
                className="mt-2 px-6 py-2.5 text-sm font-semibold">{successButtonLabel}</Button>

              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                {FIELDS.map((row, i) => (
                  <div key={i} className="flex gap-4">
                    {row.map(({ k, ...rest }) => (
                      <input
                        key={k}
                        name={k}
                        placeholder={placeholders[k]}
                        value={form[k]}
                        onChange={onChange}
                        required
                        className={`${inputCls} flex-1`}
                        {...rest}
                      />
                    ))}
                  </div>
                ))}

                <div className="flex flex-col gap-2">
                  <span className="pl-2">
                    <Label>{branchLabel}</Label>
                  </span>
                  <div className="relative">
                    <select
                      name="branch"
                      value={form.branch}
                      onChange={onChange}
                      className={`${fieldCls} h-10 cursor-pointer appearance-none pr-12 ${
                        form.branch ? "text-[#1a2c4e]" : "text-[#8fa3bf]"
                      }`}
                    >
                      <option value="" disabled>{branchPlaceholder}</option>
                      {branches.map((b, i) => (
                        <option key={`${i}-${b}`} value={b}>{b}</option>
                      ))}
                    </select>
                    <svg
                      viewBox="0 0 14 8"
                      fill="none"
                      aria-hidden
                      className="pointer-events-none absolute right-4 top-1/2 w-3.5 -translate-y-1/2"
                    >
                      <path d="M1 1L7 7L13 1" stroke="#8fa3bf" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <span className="pl-2">
                   <Label>{messageLabel}</Label>  
                  </span>
                  <textarea
                    name="message"
                    placeholder={messagePlaceholder}
                    value={form.message}
                    onChange={onChange}
                    rows={3}
                    className={`${fieldCls} resize-none py-4 text-[#1a2c4e]`}
                  />
                </div>

              <Button type="submit" fullWidth shape="pill" isLoading={loading}
                rightIcon={!loading ? <Arrow /> : undefined}
                className="mt-3 text-sm font-semibold uppercase tracking-widest">
                  {submitLabel}
                </Button>
              {error && <p role="alert" className="text-center text-sm font-medium text-rose-700">{error}</p>}

              </form>
            )}
          </div>

          <div className="hidden min-w-0 flex-1 items-center justify-center lg:flex lg:max-w-150">
            <div className="relative aspect-640/1090 w-full">
              <OptionalImage
                src={illustrationImage}
                fallback={DEFAULT_CONTENT.illustrationImage}
                alt={illustrationImageAlt}
                fill
                className="object-contain"
                sizes="600px"
                priority
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 2: Offices + Contacts + Socials ── */}
      <section className={`${pad} pb-16`}>
        <div className="mx-auto flex max-w-7xl flex-col gap-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {offices.map((o, i) => (
              <div key={`${i}-${o.title}`} className={`${card} relative overflow-hidden`}>
                <div className="absolute right-5 top-5 flex gap-2">
                  <OptionalImage className="text-gray-600 object-contain" src={officeRouteIcon} fallback={DEFAULT_CONTENT.officeRouteIcon} alt="" width={40} height={40} />
                  <OptionalImage className="text-gray-600 object-contain" src={officeLocationIcon} fallback={DEFAULT_CONTENT.officeLocationIcon} alt="" width={40} height={40} />
                </div>
                <Flag colors={o.flag} chakra={o.chakra} label={`${o.title} flag`} />
                <h3 className="mb-3 font-['Playfair_Display',Georgia,serif] text-2xl font-bold text-[#0f2557]">
                  {o.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#536782]">{o.address}</p>
              </div>
            ))}
          </div>

          <div className={card}>
            <p className="mb-5 text-sm font-bold text-[#0f2557]">{contactsHeading}</p>
            <div className="flex flex-wrap items-center gap-8">
              {contacts.map((c, i) => {
                const inner = (
                  <>
                    <span className="flex size-10 items-center justify-center rounded-xl border border-[#2563eb]/30 transition-colors group-hover:bg-[#2563eb]/10">
                      <OptionalImage src={c.icon} fallback={CONTACTS[i]?.icon} alt="" width={18} height={18} className="object-contain" />
                    </span>
                    <span className="text-sm font-semibold text-[#0f2557] transition-colors group-hover:text-[#2563eb]">
                      {c.text}
                    </span>
                  </>
                );
                // No destination: same look, no link (never a dead href).
                return c.href && c.href !== "#" ? (
                  <a key={`${i}-${c.href}`} href={c.href} className="group flex items-center gap-3">{inner}</a>
                ) : (
                  <span key={`${i}-${c.text}`} className="group flex items-center gap-3">{inner}</span>
                );
              })}
            </div>
          </div>

          <div className={card}>
            <p className="mb-5 text-sm font-bold text-[#0f2557]">{socialsHeading}</p>
            <div className="flex flex-wrap items-center justify-between gap-3 ">
              {socials.map((s, i) => {
                const socialClass = "group flex items-center gap-2 border-b-2 px-3 border-transparent bg-bottom bg-no-repeat pb-3 transition-opacity hover:opacity-75";
                const socialStyle = {
                  backgroundImage: "linear-gradient(to right, #00923F, #3163FF)",
                  backgroundSize: "100% 2px",
                };
                const inner = (
                  <>
                    <OptionalImage src={s.icon} fallback={SOCIALS[i]?.icon} alt="" width={16} height={16} className="size-4 object-contain" />
                    <span className="text-[10px] max-sm:text-xs font-medium text-[#0f2557] transition-colors group-hover:text-[#2563eb]">
                      {s.handle}
                    </span>
                    <svg
                      viewBox="0 0 12 12"
                      fill="none"
                      aria-hidden
                      className="ml-1 size-3 text-[#0f2557] transition-colors group-hover:text-[#2563eb]"
                    >
                      <path d="M2.5 9.5L9.5 2.5M9.5 2.5H4.5M9.5 2.5V7.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </>
                );
                // No destination: same look, no link (never a dead href).
                return s.href && s.href !== "#" ? (
                  <a
                    key={`${i}-${s.label}`}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    className={socialClass}
                    style={socialStyle}
                  >{inner}</a>
                ) : (
                  <span key={`${i}-${s.label}`} aria-label={s.label} className={socialClass} style={socialStyle}>{inner}</span>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 3: CTA ── */}
      <section className="relative w-full overflow-hidden" aria-label="Counselling CTA">
        <div className="relative z-10 flex flex-col items-center gap-5 bg-[#022e78] px-6 pb-10 pt-14 text-center">
          <OptionalImage
            src={ctaBackgroundImage}
            fallback={DEFAULT_CONTENT.ctaBackgroundImage}
            alt=""
            fill
            className="pointer-events-none object-cover opacity-5"
            sizes="100vw"
          />
          <p className="relative text-[clamp(12px,0.9vw,14px)] font-semibold uppercase tracking-[3.4px] text-brand-sky">
            {ctaEyebrow}
          </p>
          <h2 className="relative max-w-190 font-['DM_Serif_Display','Playfair_Display',Georgia,serif] text-[clamp(24px,3.33vw,56px)] font-bold leading-[1.15] text-white">
            {ctaTitle}
          </h2>
          {ctaHref && ctaHref !== "#" ? (
            <Link
              href={ctaHref}
              className={ctaClass}
              onClick={(e) => {
                // Already on the destination page: scroll back up to the form instead.
                if (window.location.pathname === ctaHref) {
                  e.preventDefault();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
            >
              {`${ctaLabel} `}<Arrow className="size-4" />
            </Link>
          ) : (
            <span className={ctaClass}>
              {`${ctaLabel} `}<Arrow className="size-4" />
            </span>
          )}
          <div className="relative h-[clamp(180px,22vw,420px)] w-full">
            <OptionalImage
              src={ctaImage}
              fallback={DEFAULT_CONTENT.ctaImage}
              alt={ctaImageAlt}
              fill
              className="object-cover object-center"
              sizes="100vw"
            />
            <div
              className="pointer-events-none absolute inset-0 bg-linear-to-b from-[#022e78] to-transparent to-30%"
              aria-hidden
            />
          </div>
        </div>
      </section>
    </div>
  );
}
