import Link from "next/link";
import type { Metadata } from "next";
import PageBanner from "@/components/ui/PageBanner";
import SitePageRenderer from "@/components/site-pages/SitePageRenderer";
import { getPublishedSitePage } from "@/lib/cms/site-pages/page";
import { sitePage } from "@/lib/cms/site-pages/registry";

/**
 * Public Privacy Policy / Refund Policy / Social Awareness page (Website pages › Legal &
 * Information). The published CMS version is rendered when there is one; otherwise a neutral
 * "being prepared" notice is shown (no invented policy text) and the page is kept out of search.
 */
export async function informationPageMetadata(key: string): Promise<Metadata> {
  const page = sitePage(key);
  const title = `${page?.title ?? "Information"} | StudyPalace Hub`;
  const published = await getPublishedSitePage(key);
  return published ? { title } : { title, robots: { index: false, follow: true } };
}

export default async function InformationPage({ pageKey }: { pageKey: string }) {
  const published = await getPublishedSitePage(pageKey);
  if (published) return <SitePageRenderer pageKey={pageKey} sections={published} />;
  const title = sitePage(pageKey)?.title ?? "Information";
  return <div className="flex flex-col" style={{ backgroundColor: "#e8f0f9" }}>
    <PageBanner title={title} backgroundImage="/home/about-graduation.jpg" overlayOpacity={0.5} />
    <section className="w-full px-4 py-12 sm:px-6 sm:py-16">
      <div className="mx-auto max-w-3xl rounded-2xl bg-white p-6 text-center shadow-sm sm:p-10" data-information-pending>
        <h2 className="text-2xl font-bold text-slate-900">This page is being prepared</h2>
        <p className="mt-3 leading-7 text-slate-600">The {title} will be published here soon. If you have a question in the meantime, please get in touch with our team.</p>
        <Link href="/contact-us" className="mt-6 inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ backgroundImage: "linear-gradient(134deg,#00923F 12.7%,#3163FF 87.2%)" }}>Contact Us</Link>
      </div>
    </section>
  </div>;
}
