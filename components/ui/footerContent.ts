import type { StaticImageData } from "next/image";

export type FooterLinkItem = { label: string; href: string };
export type FooterSocial = { label: string; icon: string | StaticImageData; href: string };

/**
 * Original footer content; every key is also an optional prop (Global Components CMS, Footer).
 * Every link in the original footer was a "#" placeholder, so their destinations
 * start empty: an item without a destination renders as the same styled text, not a dead link.
 */
export const FOOTER_DEFAULTS = {
  searchPlaceholder: "Search For...",
  searchTags: [
    { label: "Courses", href: "" },
    { label: "Services", href: "" },
    { label: "Nearby Counsellor", href: "" },
    { label: "Contact Us", href: "/contact-us" },
  ] as FooterLinkItem[],
  brandName: "Study Palace Hub",
  description: "Study Palace Hub: Your trusted partner for seamless MBBS abroad guidance, admissions, and career success. Turning dreams into reality!",
  readMoreLabel: "READ MORE",
  readMoreHref: "",
  officeTitle: "International Office - Russia",
  officeAddressLines: ["Office No. - 831, Proletarskaya - 150/4,", "Samara, Russia - 443001"],
  countriesHeading: "Countries",
  countryLinks: [
    { label: "MBBS in Russia", href: "" },
    { label: "MBBS in Abroad", href: "" },
    { label: "MBBS in Uzbekistan", href: "" },
    { label: "MBBS in Kyrgyzstan", href: "" },
    { label: "MBBS in Georgia", href: "" },
    { label: "MBBS in India", href: "" },
    { label: "MBBS in Kazakhstan", href: "" },
    { label: "MBBS in Bangladesh", href: "" },
  ] as FooterLinkItem[],
  usefulLinksHeading: "Useful Links",
  usefulLinks: [
    { label: "Overview", href: "" },
    { label: "Upcoming Event", href: "" },
    { label: "Services", href: "" },
    { label: "Admin Login", href: "" },
  ] as FooterLinkItem[],
  contactHeading: "Get in Touch",
  helplineLabel: "Helpline No.",
  helplineValue: "+91-9971944622, 011-40550609",
  headOfficeLabel: "Head Office",
  headOfficeValue: "806, KLJ Tower, Pitampura, Delhi - 110034",
  mailLabel: "Mail for info.",
  mailValue: "contact@studypalacehub.com",
  socialsHeading: "Our Socials",
  socials: [
    { label: "Facebook", icon: "/home/footer-facebook.svg", href: "https://www.facebook.com/studypalacehub0" },
    { label: "Instagram", icon: "/home/footer-instagram.svg", href: "https://www.instagram.com/studypalacehub.official/" },
    { label: "Twitter", icon: "/home/footer-twitter.svg", href: "" },
    { label: "YouTube", icon: "/home/footer-youtube.svg", href: "https://www.youtube.com/@Studypalacehub" },
  ] as FooterSocial[],
  copyright: "© Copyright Study Palace Hub 2026-27 All Rights Reserved.",
  // The information pages (Website pages › Legal & Information). Until each page is published it
  // shows a neutral "being prepared" notice, never invented policy text.
  legalLinks: [
    { label: "Privacy Policy", href: "/privacy-policy" },
    { label: "Refund Policy", href: "/refund-policy" },
    { label: "Social Awareness", href: "/social-awareness" },
  ] as FooterLinkItem[],
};
