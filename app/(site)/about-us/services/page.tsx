/**
 * /about-us/services — Services page
 * Accessible from the "Our Services" link in the About Us navbar dropdown.
 */

import PageBanner from "@/components/ui/PageBanner";
import ServicesGrid from "@/components/services/ServicesGrid";
import AdmissionProcess from "@/components/services/AdmissionProcess";
import FaqSection from "@/components/about-us/lastsection";
import DropCapIntro, { SERVICES_INTRO_DEFAULTS } from "@/components/site-pages/DropCapIntro";
import SitePageRenderer from "@/components/site-pages/SitePageRenderer";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";

export const metadata = {
  title: "Our Services | Study Palace Hub",
  description:
    "Explore the comprehensive services Study Palace Hub offers — from personal counseling and university selection to FMGE coaching and on-arrival support.",
};

// Website Pages CMS: a published version (Admin › Website pages) replaces the original page below,
// rendered with the same components; without one the original page is shown unchanged.
export default async function ServicesPage() {
  const published = await getPublishedSitePage("services");
  if (published) return <SitePageRenderer pageKey="services" sections={published} />;

  return (
    <div className="flex flex-col" style={{ backgroundColor: "#e8f0f9" }}>
      {/* ── Banner ── */}
      <PageBanner
        title="Our Services"
        subtitle="Comprehensive guidance for every step of your MBBS abroad journey"
        backgroundImage="/bg-doctor.jpg"
        overlayOpacity={0.5}
      />

      {/* ── Services intro: the shared DropCapIntro component renders exactly the markup the CMS
          publish path (SitePageRenderer › services-intro) uses, so an unedited publish reproduces
          the original page byte-for-byte — the previous inline copy had drifted from it. ── */}
      <DropCapIntro {...SERVICES_INTRO_DEFAULTS} titleAlign="center" eyebrow="How We Help?" bodyClassName="max-w-4xl mx-auto text-center [&_p]:text-sm md:[&_p]:text-base" />
      <ServicesGrid />
      {/* ── Admission Process timeline ── */}
      <AdmissionProcess />
      
      <div className="">

          <FaqSection/>
      </div>
      
    </div>
  );
}
