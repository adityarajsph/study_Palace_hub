"use client";

import { useState, ChangeEvent, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { Button, ButtonLink } from "@/components/ui/Button";
import OptionalImage from "@/components/ui/OptionalImage";
import { FOOTER_DEFAULTS } from "@/components/ui/footerContent";
import { NAVBAR_DEFAULTS } from "@/components/ui/navbarContent";
import { useHiddenCatalogue } from "@/components/ui/HiddenCatalogueProvider";
import { isHiddenItem } from "@/lib/cms/hidden-catalogue";
export type { FooterLinkItem, FooterSocial } from "@/components/ui/footerContent";
import {
  Search,
  Phone,
  MapPin,
  Mail,
  ArrowRight,
} from "lucide-react";

export const DEFAULT_CONTENT = FOOTER_DEFAULTS;

export type FooterProps = Partial<typeof DEFAULT_CONTENT>;

/** A link when it has a destination; otherwise the same styling as plain text (never href="#"). External https links open in a new tab with referrer protection. */
function MaybeLink({ href, className, children, block = false, target, rel, ariaLabel }: { href: string; className: string; children: ReactNode; block?: boolean; target?: string; rel?: string; ariaLabel?: string }) {
  if (href) return <Link href={href} target={target} rel={rel} aria-label={ariaLabel} className={className}>{children}</Link>;
  return block ? <div className={className}>{children}</div> : <span className={className}>{children}</span>;
}

export default function Footer({
  searchPlaceholder = DEFAULT_CONTENT.searchPlaceholder,
  searchTags = DEFAULT_CONTENT.searchTags,
  brandName = DEFAULT_CONTENT.brandName,
  description = DEFAULT_CONTENT.description,
  readMoreLabel = DEFAULT_CONTENT.readMoreLabel,
  readMoreHref = DEFAULT_CONTENT.readMoreHref,
  officeTitle = DEFAULT_CONTENT.officeTitle,
  officeAddressLines = DEFAULT_CONTENT.officeAddressLines,
  countriesHeading = DEFAULT_CONTENT.countriesHeading,
  countryLinks = DEFAULT_CONTENT.countryLinks,
  usefulLinksHeading = DEFAULT_CONTENT.usefulLinksHeading,
  usefulLinks = DEFAULT_CONTENT.usefulLinks,
  contactHeading = DEFAULT_CONTENT.contactHeading,
  helplineLabel = DEFAULT_CONTENT.helplineLabel,
  helplineValue = DEFAULT_CONTENT.helplineValue,
  headOfficeLabel = DEFAULT_CONTENT.headOfficeLabel,
  headOfficeValue = DEFAULT_CONTENT.headOfficeValue,
  mailLabel = DEFAULT_CONTENT.mailLabel,
  mailValue = DEFAULT_CONTENT.mailValue,
  socialsHeading = DEFAULT_CONTENT.socialsHeading,
  socials = DEFAULT_CONTENT.socials,
  copyright = DEFAULT_CONTENT.copyright,
  legalLinks = DEFAULT_CONTENT.legalLinks,
}: FooterProps = {}) {
  const [searchValue, setSearchValue] = useState<string>("");
  // Links of inactive countries are not shown (built-in or saved in the CMS; saved links are not changed).
  const hidden = useHiddenCatalogue();
  const visibleCountryLinks = countryLinks.filter((country) => !isHiddenItem(hidden, { name: country.label, href: country.href }));

  return (
    <footer className="w-full text-white relative overflow-hidden bg-[#020b18]">
      {/* Background radial/linear shader gradients */}
      <div className="absolute inset-0 pointer-events-none z-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 90% 70% at 20% 30%, rgba(0, 180, 200, 0.15) 0%, rgba(0, 20, 50, 0.9) 60%, rgba(2, 11, 24, 1) 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(135deg, rgba(0, 146, 63, 0.1) 0%, rgba(49, 99, 255, 0.15) 50%, rgba(0, 15, 35, 0.7) 100%)",
          }}
        />
        {/* Slanted laser beam background overlay */}
        <div
          className="absolute inset-0 opacity-25"
          style={{
            background:
              "linear-gradient(125deg, transparent 0%, rgba(0,240,255,0.08) 40%, rgba(0,240,255,0.22) 50%, rgba(0,240,255,0.08) 60%, transparent 100%)",
          }}
        />
      </div>

      <div className="relative z-10 max-w-350 mx-auto px-6 lg:px-12 pt-12 pb-2">
        {/* Top Search Bar & Action Buttons */}
        <div className="mb-16">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-6 pb-6">
            <div className="flex items-center gap-4 flex-1">
              <div className="relative flex items-center justify-center p-2 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                <Search className="w-6 h-6 text-[#22d3ee]" />
              </div>
              <input
                type="text"
                value={searchValue}
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  setSearchValue(e.target.value)
                }
                placeholder={searchPlaceholder}
                className="bg-transparent text-white text-lg font-light placeholder-white/60 outline-none w-full"
                style={{ fontFamily: "'Inter', sans-serif" }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {searchTags.map((tag, i) => tag.href ? (
<ButtonLink key={`${i}-${tag.label}`} href={tag.href} variant="dark" size="bare" shape="lg"
  className="px-6 py-2.5 text-sm shadow-[0_0_15px_rgba(0,200,255,0.05)]">
                  {tag.label}
                </ButtonLink>
              ) : (
<Button key={`${i}-${tag.label}`} variant="dark" size="bare" shape="lg"
  className="px-6 py-2.5 text-sm shadow-[0_0_15px_rgba(0,200,255,0.05)]">
                  {tag.label}
                </Button>
              ))}
            </div>
          </div>
          {/* Divider Line */}
          <div className="h-px w-full bg-linear-to-r from-transparent via-cyan-500/30 to-transparent" />
        </div>

        {/* 5 Main Grid Columns */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Column 1: Brand Info & International Office (3 cols) */}
          <div className="lg:col-span-3 flex flex-col space-y-6">
            {/* Navbar logo with a light "HUB" for the dark footer (public/study_ph_logo_footer.png). The Navbar keeps the original file. brandName stays in the DOM as the accessible heading. */}
            <h2 className="sr-only">{brandName}</h2>
            <Image
              src="/study_ph_logo_footer.png"
              alt={NAVBAR_DEFAULTS.logoAlt}
              width={221}
              height={46}
              className="self-start w-auto max-w-full"
              style={{ height: "clamp(40px,3.2vw,56px)", width: "auto", objectFit: "contain", marginLeft: "calc(clamp(40px,3.2vw,56px) * -0.1487)" }}
            />
            <p className="text-white/70 text-sm leading-relaxed font-light">
              {description}
            </p>

            <div>
              {readMoreHref ? (
<ButtonLink href={readMoreHref} variant="brandWide" size="bare" shape="md"
  className="px-6 py-2.5 text-xs font-bold uppercase tracking-wider">
                {readMoreLabel}
              </ButtonLink>
              ) : (
<Button variant="brandWide" size="bare" shape="md"
  className="px-6 py-2.5 text-xs font-bold uppercase tracking-wider">
                {readMoreLabel}
              </Button>
              )}
            </div>

            <div className="border-l-2 border-[#0092ff] pl-4 py-1 space-y-1">
              <p className="text-[#3b82f6] text-sm font-semibold">
                {officeTitle}
              </p>
              <p className="text-white/60 text-xs leading-relaxed">
                {officeAddressLines.map((line, i) => (
                  <span key={i}>{i > 0 && <br />}{line}</span>
                ))}
              </p>
            </div>
          </div>

          {/* Column 2: Countries (2 cols) */}
          <div className="lg:col-span-2 flex flex-col space-y-4">
            <h3
              className="text-xl font-semibold text-white mb-2"
              style={{ fontFamily: "'Frank Ruhl Libre', serif" }}
            >
              {countriesHeading}
            </h3>
            <ul className="space-y-2.5">
              {visibleCountryLinks.map((country, i) => (
                <li key={`${i}-${country.label}`} className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 inline-block" />
                  <MaybeLink
                    href={country.href}
                    className="text-white/80 hover:text-cyan-300 text-sm transition-colors duration-200"
                  >
                    {country.label}
                  </MaybeLink>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Useful Links (2 cols) */}
          <div className="lg:col-span-2 flex flex-col space-y-4">
            <h3
              className="text-xl font-semibold text-white mb-2"
              style={{ fontFamily: "'Frank Ruhl Libre', serif" }}
            >
              {usefulLinksHeading}
            </h3>
            <ul className="space-y-3">
              {usefulLinks.map((link, i) => (
                <li key={`${i}-${link.label}`}>
                  <MaybeLink
                    href={link.href}
                    className="text-white/80 hover:text-cyan-300 text-sm transition-colors duration-200 block"
                  >
                    {link.label}
                  </MaybeLink>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Get in Touch (3 cols) */}
          <div className="lg:col-span-3 flex flex-col space-y-4">
            <h3
              className="text-xl font-semibold text-white mb-2"
              style={{ fontFamily: "'Frank Ruhl Libre', serif" }}
            >
              {contactHeading}
            </h3>

            {/* Helpline Card */}
            <div className="p-4 rounded-xl border border-cyan-500/30 bg-[#06182e]/80 backdrop-blur-md flex items-start gap-3 shadow-[0_0_20px_rgba(0,180,255,0.06)] hover:border-cyan-400/50 transition-all">
              <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 mt-0.5">
                <Phone className="w-4 h-4 text-cyan-400" />
              </div>
              <div>
                <p className="text-xs text-white/50 font-medium">{helplineLabel}</p>
                <p className="text-sm text-white font-semibold mt-0.5">
                  {helplineValue}
                </p>
              </div>
            </div>

            {/* Head Office Card */}
            <div className="p-4 rounded-xl border border-cyan-500/30 bg-[#06182e]/80 backdrop-blur-md flex items-start gap-3 shadow-[0_0_20px_rgba(0,180,255,0.06)] hover:border-cyan-400/50 transition-all">
              <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 mt-0.5">
                <MapPin className="w-4 h-4 text-cyan-400" />
              </div>
              <div>
                <p className="text-xs text-white/50 font-medium">{headOfficeLabel}</p>
                <p className="text-sm text-white font-medium mt-0.5 leading-tight">
                  {headOfficeValue}
                </p>
              </div>
            </div>

            {/* Mail Card */}
            <div className="p-4 rounded-xl border border-cyan-500/30 bg-[#06182e]/80 backdrop-blur-md flex items-start gap-3 shadow-[0_0_20px_rgba(0,180,255,0.06)] hover:border-cyan-400/50 transition-all">
              <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 mt-0.5">
                <Mail className="w-4 h-4 text-cyan-400" />
              </div>
              <div>
                <p className="text-xs text-white/50 font-medium">{mailLabel}</p>
                <p className="text-sm text-white font-medium mt-0.5 break-all">
                  {mailValue}
                </p>
              </div>
            </div>
          </div>

          {/* Column 5: Our Socials (2 cols) */}
          <div className="lg:col-span-2 flex flex-col space-y-4 relative">
            <h3
              className="text-xl font-semibold text-white mb-2"
              style={{ fontFamily: "'Frank Ruhl Libre', serif" }}
            >
              {socialsHeading}
            </h3>

            <div className="divide-y divide-white/10 border-t border-b border-white/10">
              {/* A network without a profile URL (e.g. Twitter/X until one is provided) is left out, not shown as a dead row. */}
              {socials.filter((social) => social.href).map((social, i) => {
                return (
                  <MaybeLink
                    key={`${i}-${social.label}`}
                    href={social.href}
                    block
                    target="_blank"
                    rel="noopener noreferrer"
                    ariaLabel={`${social.label} (opens in a new tab)`}
                    className="py-3 flex items-center justify-between group text-white/80 hover:text-cyan-300 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-1.5 rounded-md bg-cyan-500/10 text-cyan-400 group-hover:bg-cyan-500/20 transition-colors relative w-6 h-6 flex items-center justify-center">
                        <OptionalImage
                          src={social.icon}
                          alt={social.label}
                          width={18}
                          height={18}
                          className="object-contain"
                        />
                      </div>
                      <span className="text-sm font-medium">{social.label}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-white/40 group-hover:text-cyan-300 group-hover:translate-x-1 transition-all" />
                  </MaybeLink>
                );
              })}
            </div>

          </div>
        </div>

        {/* Bottom Sub-Footer Copyright & Legal Links Bar */}
        <div className="mt-12 pt-6 border-t border-cyan-500/20 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/60">
          <p>{copyright}</p>
          {/* Phones: whole labels wrap as units and get a taller tap area (they were 16px-tall, 2-line labels at 320px). */}
          <div className="flex flex-wrap items-center justify-center gap-x-6">
            <span className="inline-block whitespace-nowrap py-2 sm:py-0">
              Delivered by{" "}
              <a
                href="https://www.wifrit.com/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WIFRIT (opens in a new tab)"
                className="font-bold bg-linear-to-r from-[#00923F] to-[#3163FF] bg-clip-text text-transparent hover:opacity-80 transition-opacity"
              >
                WIFRIT
              </a>
            </span>
            {legalLinks.map((link, i) => (
              <MaybeLink key={`${i}-${link.label}`} href={link.href} className="inline-block whitespace-nowrap py-2 sm:py-0 hover:text-cyan-300 transition-colors">
                {link.label}
              </MaybeLink>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
