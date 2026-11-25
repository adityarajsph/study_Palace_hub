import { notFound, redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import { sitePage } from "@/lib/cms/site-pages/registry";
import SitePageEditorClient from "@/components/cms/pages/SitePageEditorClient";
import { liveCountriesListing } from "@/lib/cms/site-pages/countries-data";
import { liveGallery } from "@/lib/cms/gallery/cards";

export const dynamic = "force-dynamic";

/**
 * Website Pages editor (/admin/dashboard/pages/<key>): the shared CMS page editor for one Navbar
 * page. Same access rules as Main Page: a session and `cms.pages.write`. `?preview=1` is the private
 * full-page draft preview (Blog also accepts `&post=<address>` to preview one draft post).
 */
export default async function SitePageEditorPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.pages.write"))) redirect("/admin/dashboard");
  if (!sitePage(page)) notFound();
  // Total Countries previews the live Country/University records (render-time only; never saved into the page).
  const liveCountries = page === "countries" ? await liveCountriesListing() : undefined;
  // Images gallery previews the published Gallery CMS albums (render-time only, same as /gallery/images).
  const galleryListing = page === "gallery-images" ? await liveGallery() : undefined;
  return <SitePageEditorClient pageKey={page} liveCountries={liveCountries} liveGallery={galleryListing} />;
}
