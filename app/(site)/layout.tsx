import Navbar from "@/components/ui/Navbar";
import Footer from "@/components/ui/Footer";
import { getPublishedFooterProps, getPublishedNavbarProps } from "@/lib/cms/homepage/page";
import { getHiddenCatalogue } from "@/lib/cms/records";
import HiddenCatalogueProvider from "@/components/ui/HiddenCatalogueProvider";
import LeadSourceTracker from "@/components/leads/LeadSourceTracker";
import ServerScript from "@/components/seo/ServerScript";

/**
 * Every public page renders the published CMS navbar and footer (below) and most render published CMS page content,
 * so they are rendered at request time from the database. Without this, pages with no other request-time input were
 * prerendered at build and served from the Next.js response cache (`x-nextjs-cache: HIT`, `s-maxage=31536000`);
 * the publish APIs' revalidatePath only clears that cache on the one server instance that handled the publish
 * request (node_modules/next/dist/docs/01-app/02-guides/self-hosting.md: on-demand revalidation needs a single
 * instance with persistent disk or a shared cache handler). AWS Amplify runs several ephemeral instances, so
 * published changes (e.g. /about-us/career) never reached visitors until the next build. Request-time rendering
 * needs no shared cache and no redeploy: a published change is visible on the next request. Applies to every
 * route under this layout, including pages that also export `revalidate`.
 */
export const dynamic = "force-dynamic";

/** Records a tap on the mobile menu button made before the Navbar is hydrated (see below). */
const NAV_TAP_RECORDER = `document.addEventListener("click",function(e){var r=document.documentElement;if(r.dataset.navReady)return;var t=e.target;if(t&&t.closest&&t.closest('header button[aria-label="Open menu"]'))r.dataset.navPending="1";},true);`;

/**
 * The navbar and footer are the original built-in ones until an admin publishes a CMS navbar or
 * footer (Global Components › Navbar / Footer, published independently); publishing/unpublishing
 * revalidates every page under the root layout. Both loaders never throw, so the original navbar
 * and footer are always the fallback. Each is rendered exactly once here.
 */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [navbar, footer, hidden] = await Promise.all([getPublishedNavbarProps(), getPublishedFooterProps(), getHiddenCatalogue()]);
  return (
    <HiddenCatalogueProvider hidden={hidden}>
      <Navbar {...(navbar ?? {})} />
      {/* Until the Navbar is hydrated its menu button has no handler, so a tap on a phone was lost while the
          page was still loading. This records such a tap (mouse, touch or keyboard Enter/Space all produce a
          click); the Navbar opens the menu once it is interactive (components/ui/Navbar.tsx). It changes no
          markup and does nothing after hydration. */}
      <ServerScript code={NAV_TAP_RECORDER} />
      <main className="flex flex-1 flex-col relative">{children}</main>
      <Footer {...(footer ?? {})} />
      {/* Remembers which call-to-action led a visitor to an enquiry form (renders nothing). */}
      <LeadSourceTracker />
    </HiddenCatalogueProvider>
  );
}
