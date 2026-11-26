import Navbar from "@/components/ui/Navbar";
import Footer from "@/components/ui/Footer";
import { getPublishedFooterProps, getPublishedNavbarProps } from "@/lib/cms/homepage/page";
import LeadSourceTracker from "@/components/leads/LeadSourceTracker";
import ServerScript from "@/components/seo/ServerScript";

/** Records a tap on the mobile menu button made before the Navbar is hydrated (see below). */
const NAV_TAP_RECORDER = `document.addEventListener("click",function(e){var r=document.documentElement;if(r.dataset.navReady)return;var t=e.target;if(t&&t.closest&&t.closest('header button[aria-label="Open menu"]'))r.dataset.navPending="1";},true);`;

/**
 * The navbar and footer are the original built-in ones until an admin publishes a CMS navbar or
 * footer (Global Components › Navbar / Footer, published independently); publishing/unpublishing
 * revalidates every page under the root layout. Both loaders never throw, so the original navbar
 * and footer are always the fallback. Each is rendered exactly once here.
 */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [navbar, footer] = await Promise.all([getPublishedNavbarProps(), getPublishedFooterProps()]);
  return (
    <>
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
    </>
  );
}
