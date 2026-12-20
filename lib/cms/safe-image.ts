/**
 * Image-source allow-list shared by CMS validation and public renderers. Deliberately free of Zod so that public
 * client components (homepage / site-page renderers) can import it without shipping Zod to the browser.
 */
import { isOwnCloudinaryUrl } from "@/lib/cms/cloudinary-url";

export const isSafeCountryImage = (value: string): boolean => {
  if (value === "") return true;
  // Local images must be image files under public/, never app routes, API endpoints or build assets.
  if (value.startsWith("/")) return /^\/(?!api\/|_next\/|admin\/)[A-Za-z0-9._~/-]+\.(?:png|jpe?g|webp|avif|gif|svg)$/i.test(value) && !value.includes("..");
  try {
    const url = new URL(value);
    const approvedHosts = new Set(["images.unsplash.com", "flagcdn.com", "www.figma.com"]);
    for (const envValue of [process.env.CMS_S3_PUBLIC_BASE_URL, process.env.NEXT_PUBLIC_SITE_URL]) {
      if (!envValue) continue;
      try { approvedHosts.add(new URL(envValue).hostname); } catch { /* invalid optional host */ }
    }
    // Cloudinary's host is shared by every account: only this site's own public image deliveries are approved.
    if (isOwnCloudinaryUrl(url)) return true;
    return url.protocol === "https:" && url.port === "" && !url.username && !url.password && approvedHosts.has(url.hostname);
  } catch {
    return false;
  }
};
