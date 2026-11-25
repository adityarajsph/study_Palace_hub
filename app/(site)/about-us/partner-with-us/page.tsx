/**
 * /about-us/partner-with-us
 * Accessible from "Partner With Us" in the About Us navbar dropdown.
 */

import PageBanner from "@/components/ui/PageBanner";
import PartnerBenefits from "@/components/partner-with-us/PartnerBenefits";
import PartnershipScope from "@/components/partner-with-us/PartnershipScope";
import BenefitsGallery from "@/components/partner-with-us/BenefitsGallery";
import PartnerContactSection from "@/components/partner-with-us/PartnerContactSection";
import ExclusiveUniversities from "@/components/partner-with-us/ExclusiveUniversities";
import FaqSection from "@/components/about-us/lastsection";
import SitePageRenderer from "@/components/site-pages/SitePageRenderer";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";

export const metadata = {
  title: "Partner With Us | Study Palace Hub",
  description:
    "Partner with Study Palace Hub to help aspiring medical students achieve their dreams of studying MBBS abroad.",
};

// Website Pages CMS: a published version (Admin › Website pages) replaces the original page below,
// rendered with the same components; without one the original page is shown unchanged.
export default async function PartnerWithUsPage() {
  const published = await getPublishedSitePage("partner-with-us");
  if (published) return <SitePageRenderer pageKey="partner-with-us" sections={published} />;

  return (
    <div className="flex flex-col" style={{ backgroundColor: "#e8f0f9" }}>

      {/* ── Section 1: Banner ── */}
      <PageBanner
        title="Partner With Us"
        subtitle="Join us in empowering aspiring medical students to achieve their dreams of studying MBBS abroad."
        backgroundImage="/home/about-graduation.jpg"
        overlayOpacity={0.5}
      />

      {/* ── Section 2: Why Partner With Us ── */}
      {/* <WhyPartnerWithUs /> */}

      {/* ── Section 3: Partner Benefits ── */}
      <PartnerBenefits />

      {/* ── Section 4: Partnership Scope ── */}
      <PartnershipScope />

      {/* ── Section 5: Benefits Gallery ── */}
      <BenefitsGallery />

      {/* ── Section 6: Get In Touch / Contact Form ── */}
      <PartnerContactSection />

      {/* ── Section 7: Our Exclusive Universities ── */}
      <ExclusiveUniversities />
      <FaqSection slim={false}/>
    </div>
  );
}
