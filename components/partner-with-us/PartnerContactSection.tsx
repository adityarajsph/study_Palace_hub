"use client";

/**
 * PartnerContactSection — Figma nodes 634:2281 (desktop) + 970:1197 (mobile)
 * Partner With Us page — 6th component
 *
 * Structure:
 *  - Dark navy band with a subtle diagonal light streak
 *      Desktop: photo (left) + contact info & social links below it
 *              + inquiry form card (right)
 *      Mobile:  photo → form → contact info → social links (all stacked)
 */

import { useState } from "react";
import type { StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";
import { Button } from "@/components/ui/Button";
import photo from "@/public/about-us/bg-midsection.jpg";
import { leadErrorText, useLeadSubmit } from "@/components/leads/useLeadSubmit";

// ── Arrow icon ────────────────────────────────────────────────────────────────
function ArrowRight({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M5 12H19M19 12L13 6M19 12L13 18" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

// ── Chevron down ──────────────────────────────────────────────────────────────
function ChevronDown() {
  return (
    <svg width="14" height="8" viewBox="0 0 14 8" fill="none" aria-hidden>
      <path d="M1 1L7 7L13 1" stroke="#536782" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

// ── External link arrow (diagonal) ───────────────────────────────────────────
function ExtLink() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0">
      <path d="M7 17L17 7M17 7H7M17 7V17" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

// ── Shared input styles ───────────────────────────────────────────────────────
const inputCls = "w-full h-12 xl:h-13 rounded-lg border border-[#d9dbde] bg-white px-4 text-sm font-medium text-[#1a2c4e] placeholder:text-[#8fa3bf] outline-none focus:border-brand-blue focus:ring-2 focus:ring-blue-100 transition-all";

// ── Editable content ─────────────────────────────────────────────────────────
/** One "Reach us through" card (CMS row). An empty `icon` keeps the original icon at that position. */
export type ContactItem = { icon: string; label: string; value: string };
/** One "Connect with us" row (CMS row). Empty `href` = the same row without a link. */
export type SocialItem = { icon: string; handle: string; href: string };

/**
 * Original partner contact content; every key is also an optional prop (CMS-editable). Only the
 * presentation is editable: the inquiry form's state, validation and submit behaviour are fixed.
 */
export const DEFAULT_CONTENT = {
  /** Photo above the contact details (desktop) / above the form (phones, tablets). */
  image: photo as string | StaticImageData,
  imageAlt: "Students studying at a university library",
  contactHeading: "Reach us through",
  // ── Contact info data ──
  contacts: [
    { icon: "/home/footer-phone.svg", label: "Helpline No.", value: "+91-9971944622, 011-40550609" },
    { icon: "/svg/contact-us-location.svg", label: "Head Office", value: "806, KLJ Tower, Pitampura, Delhi - 110034" },
    { icon: "/home/footer-mail.svg", label: "Mail for info.", value: "contact@studypalacehub.com" },
  ] as ContactItem[],
  socialsHeading: "Connect with us",
  // ── Social links data ──
  socials: [
    { icon: "/home/footer-facebook.svg", handle: "studypalacehub0", href: "https://facebook.com" },
    { icon: "/home/footer-instagram.svg", handle: "studypalacehub.official", href: "https://instagram.com" },
    { icon: "/home/footer-linkedin.svg", handle: "study-palace-hub", href: "https://linkedin.com" },
    { icon: "/home/footer-pinterest.svg", handle: "Studypalacehub12", href: "https://pinterest.com" },
    { icon: "/home/footer-youtube.svg", handle: "@Studypalacehub", href: "https://youtube.com" },
  ] as SocialItem[],
  // ── Inquiry form texts (labels / placeholders only) ──
  firstNamePlaceholder: "First Name*",
  lastNamePlaceholder: "Last Name*",
  phonePlaceholder: "Phone Number*",
  emailPlaceholder: "Email Address*",
  organizationPlaceholder: "Organization Name",
  countryPlaceholder: "Country",
  countryOptions: ["India", "Russia", "Georgia", "Uzbekistan", "Kazakhstan", "Nepal"],
  cityPlaceholder: "City*",
  statePlaceholder: "State*",
  detailsLabel: "Details",
  messagePlaceholder: "Write Your Message here",
  submitLabel: "SUBMIT",
  successTitle: "Thank You for Reaching Out!",
  successText:
    "Your partnership inquiry has been submitted. Our business development team will contact you within 24 hours.",
  successButtonLabel: "Send Another Message",
};

type PartnerContactContent = typeof DEFAULT_CONTENT;
type FormContent = Pick<
  PartnerContactContent,
  | "firstNamePlaceholder" | "lastNamePlaceholder" | "phonePlaceholder" | "emailPlaceholder"
  | "organizationPlaceholder" | "countryPlaceholder" | "countryOptions" | "cityPlaceholder"
  | "statePlaceholder" | "detailsLabel" | "messagePlaceholder" | "submitLabel" | "successTitle"
  | "successText" | "successButtonLabel"
>;
type PartnerContactSectionProps = Partial<PartnerContactContent>;

// ── Contact info card ─────────────────────────────────────────────────────────
function ContactCard({ item, fallbackIcon }: { item: ContactItem; fallbackIcon?: string }) {
  return (
    <div
      className="flex items-start gap-3 rounded-xl border border-white/12 p-4"
      style={{
        backgroundImage:
          "linear-gradient(145.45deg, rgba(0,146,63,0.10) 12.704%, rgba(49,99,255,0.10) 87.17%)",
      }}
    >
      <OptionalImage
        src={item.icon}
        fallback={fallbackIcon}
        alt=""
        width={22}
        height={22}
        className="mt-0.5 size-5 shrink-0 object-contain"
      />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm font-semibold text-white">{item.label}</p>
        <p className="text-sm leading-snug text-white/75 wrap-anywhere">{item.value}</p>
      </div>
    </div>
  );
}

// ── Social link row ───────────────────────────────────────────────────────────
function SocialRow({ item, fallbackIcon }: { item: SocialItem; fallbackIcon?: string }) {
  const className = "flex items-center justify-between gap-3 py-3.5 transition-opacity hover:opacity-75";
  const content = (
    <>
      <span className="flex min-w-0 items-center gap-3">
        <OptionalImage
          src={item.icon}
          fallback={fallbackIcon}
          alt=""
          width={20}
          height={20}
          className="size-5 shrink-0 object-contain"
        />
        <span className="truncate text-sm font-medium text-white">{item.handle}</span>
      </span>
      <ExtLink />
    </>
  );
  // No destination: the same row, without a dead link.
  if (!item.href || item.href.trim() === "" || item.href.trim() === "#") {
    return <div className={className}>{content}</div>;
  }
  return (
    <a
      href={item.href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {content}
    </a>
  );
}

// ── Contact form ──────────────────────────────────────────────────────────────
function ContactForm({ content }: { content: FormContent }) {
  const [form, setForm] = useState({ firstName:"", lastName:"", phone:"", email:"", org:"", country:"", city:"", state:"", message:"" });
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const { submit, submitting } = useLeadSubmit("partner");
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm(p => ({ ...p, [k]: e.target.value }));

  // Stored as a partnership lead (Admin › Lead Management) and emailed to the configured address.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const { org, ...rest } = form;
    const result = await submit({ ...rest, organization: org });
    if (result.ok) setSubmitted(true);
    else setError(leadErrorText(result));
  };

  const cardCls =
    "rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-[0px_21px_30px_rgba(0,0,0,0.18)] backdrop-blur-sm sm:p-6 xl:p-8";

  if (submitted) {
    return (
      <div className={`${cardCls} flex min-h-100 flex-col items-center justify-center gap-4 text-center`}>
        <div className="flex size-16 items-center justify-center rounded-full bg-green-100 text-3xl font-bold text-brand-green">
          ✓
        </div>
        <h3 className="text-2xl font-bold text-white">{content.successTitle}</h3>
        <p className="max-w-md text-white/80">
          {content.successText}
        </p>
        <Button variant="brandSolid"
          onClick={() => setSubmitted(false)}
          className="mt-4 rounded-xl px-6 py-2.5 font-medium text-white transition-opacity hover:opacity-90"
        >
          {content.successButtonLabel}
        </Button>
      </div>
    );
  }

  return (
    <div className={cardCls}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {/* First + Last name */}
        <div className="grid grid-cols-2 gap-3">
          <input type="text" required placeholder={content.firstNamePlaceholder} value={form.firstName} onChange={set("firstName")} className={inputCls} />
          <input type="text" placeholder={content.lastNamePlaceholder} value={form.lastName} onChange={set("lastName")} className={inputCls} />
        </div>

        <input type="tel" required placeholder={content.phonePlaceholder} value={form.phone} onChange={set("phone")} className={inputCls} />

        <input type="email" required placeholder={content.emailPlaceholder} value={form.email} onChange={set("email")} className={inputCls} />

        <input type="text" placeholder={content.organizationPlaceholder} value={form.org} onChange={set("org")} className={inputCls} />

        {/* Country dropdown */}
        <div className="relative">
          <select
            value={form.country}
            onChange={set("country")}
            className={`${inputCls} cursor-pointer appearance-none pr-10 ${form.country ? "text-[#1a2c4e]" : "text-[#8fa3bf]"}`}
          >
            <option value="" disabled>{content.countryPlaceholder}</option>
            {content.countryOptions.map((country, i) => <option key={i}>{country}</option>)}
          </select>
          <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2">
            <ChevronDown />
          </div>
        </div>

        {/* City + State */}
        <div className="grid grid-cols-2 gap-3">
          <input type="text" placeholder={content.cityPlaceholder} value={form.city} onChange={set("city")} className={inputCls} />
          <input type="text" placeholder={content.statePlaceholder} value={form.state} onChange={set("state")} className={inputCls} />
        </div>

        {/* Details */}
        <div className="flex flex-col gap-2 pt-1">
          <p className="text-sm font-bold uppercase tracking-wide text-white">{content.detailsLabel}</p>
          <textarea
            placeholder={content.messagePlaceholder}
            value={form.message}
            onChange={set("message")}
            rows={4}
            className="w-full min-h-28 resize-none rounded-lg border border-[#d9dbde] bg-white px-4 py-3 text-sm font-medium text-[#1a2c4e] placeholder:text-[#8fa3bf] outline-none transition-all focus:border-brand-blue focus:ring-2 focus:ring-blue-100"
          />
        </div>

        {/* Submit */}
        <Button variant="brand"
          type="submit"
          fullWidth
          isLoading={submitting}
          rightIcon={<ArrowRight />}
          className="mt-1 h-14 rounded-lg text-sm font-semibold uppercase tracking-wide text-white transition-opacity hover:opacity-90 active:scale-[0.98]"
          style={{ backgroundImage: "linear-gradient(163.77deg, #00923F 12.704%, #3163FF 87.17%)" }}
        >
          {content.submitLabel}
        </Button>
        {error && <p role="alert" className="text-center text-sm font-medium text-rose-300">{error}</p>}
      </form>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function PartnerContactSection(props: PartnerContactSectionProps = {}) {
  // Every key falls back to its original value when the prop is not given.
  const c: PartnerContactContent = { ...DEFAULT_CONTENT };
  for (const key of Object.keys(DEFAULT_CONTENT) as (keyof PartnerContactContent)[]) {
    if (props[key] !== undefined) (c as Record<string, unknown>)[key] = props[key];
  }
  const { image, imageAlt, contactHeading, contacts, socialsHeading, socials } = c;
  const contactCards = contacts.map((item, i) => (
    <ContactCard key={i} item={item} fallbackIcon={DEFAULT_CONTENT.contacts[i]?.icon} />
  ));
  const socialRows = socials.map((item, i) => (
    <SocialRow key={i} item={item} fallbackIcon={DEFAULT_CONTENT.socials[i]?.icon} />
  ));

  return (
    <div className="w-full">
      {/* ══════════════════════════════════════════
          DARK BAND
      ══════════════════════════════════════════ */}
      <div
        id="partner-contact"
        className="relative w-full overflow-hidden"
        style={{ backgroundColor: "#00142d" }}
      >
        {/* soft diagonal light streak (design background) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(115deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.02) 26%, rgba(255,255,255,0) 46%, rgba(49,99,255,0.10) 100%)",
          }}
        />

        <div className="relative mx-auto w-full max-w-[1720px] px-5 py-14 sm:px-8 lg:px-16 lg:py-24 2xl:px-25 2xl:py-25.75">

          {/* ── DESKTOP layout (hidden below xl) ── */}
          <div className="hidden items-start gap-10 xl:flex xl:gap-16">

            {/* LEFT column: photo + contact info + social links */}
            <div className="flex min-w-0 flex-1 flex-col gap-10 xl:gap-12">

              {/* Photo */}
              <div className="relative aspect-11/5 w-full overflow-hidden rounded-2xl">
                <OptionalImage
                  src={image}
                  fallback={photo}
                  alt={imageAlt}
                  fill
                  className="object-cover object-center"
                  sizes="(max-width: 1920px) 55vw, 950px"
                />
              </div>

              {/* Contact + Socials side by side */}
              <div className="grid grid-cols-[1.12fr_1fr] gap-8 xl:gap-10">

                {/* Contact info */}
                <div className="flex min-w-0 flex-col gap-5">
                  <h3 className="text-xl font-bold text-white xl:text-2xl" style={{ fontFamily: "Frank Ruhl Libre, serif" }}>
                    {contactHeading}
                  </h3>
                  <div className="flex flex-col gap-3">
                    {contactCards}
                  </div>
                </div>

                {/* Social links */}
                <div className="flex min-w-0 flex-col gap-5">
                  <h3 className="text-xl font-bold text-white xl:text-2xl" style={{ fontFamily: "Frank Ruhl Libre, serif" }}>
                    {socialsHeading}
                  </h3>
                  <div className="flex flex-col divide-y divide-white/10">
                    {socialRows}
                  </div>
                </div>

              </div>
            </div>

            {/* RIGHT column: form card */}
            <div className="w-[41%] shrink-0 xl:w-[43%]">
              <ContactForm content={c} />
            </div>

          </div>

          {/* ── STACKED layout (phones + tablets, hidden on xl+) ── */}
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 xl:hidden">

            {/* Photo */}
            <div className="relative aspect-11/5 w-full overflow-hidden rounded-2xl">
              <OptionalImage
                src={image}
                fallback={photo}
                alt={imageAlt}
                fill
                className="object-cover object-center"
                sizes="100vw"
              />
            </div>

            {/* Form */}
            <ContactForm content={c} />

            {/* Contact info */}
            <div className="flex flex-col gap-5">
              <h3 className="text-[22px] font-bold text-white" style={{ fontFamily: "Frank Ruhl Libre, serif" }}>
                {contactHeading}
              </h3>
              <div className="flex flex-col gap-3">
                {contactCards}
              </div>
            </div>

            {/* Social links */}
            <div className="flex flex-col gap-5">
              <h3 className="text-[22px] font-bold text-white" style={{ fontFamily: "Frank Ruhl Libre, serif" }}>
                {socialsHeading}
              </h3>
              <div className="flex flex-col divide-y divide-white/10">
                {socialRows}
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
