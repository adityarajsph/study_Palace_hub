import ContactSection from "@/components/about-us/ContactSection";
import ContactHeroBanner from "@/components/contact-us/ContactHeroBanner";
import SitePageRenderer from "@/components/site-pages/SitePageRenderer";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";

export const metadata = {
  title: "Contact Us | StudyPalace Hub",
  description:
    "Get in touch with StudyPalace Hub counselors for guidance on studying MBBS abroad. Reach us through phone, email, or visit our offices in India and Russia.",
};

// Website Pages CMS: a published version (Admin › Website pages) replaces the original page below,
// rendered with the same components; without one the original page is shown unchanged.
export default async function ContactUsPage() {
  const published = await getPublishedSitePage("contact-us");
  if (published) return <SitePageRenderer pageKey="contact-us" sections={published} />;

  return (
    <div className="flex flex-col min-h-screen">
      <ContactHeroBanner />
      <ContactSection />
    </div>
  );
}
