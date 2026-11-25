import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/cms/blogs/seo";

/**
 * robots.txt: crawling guidance only. Admin and API routes are protected by authentication, not by this file.
 * Public pages are never disallowed here, so search engines can read their noindex directives where set.
 * Lists every sitemap the site generates.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] }],
    sitemap: [
      `${origin}/sitemap.xml`,
      `${origin}/collections/blog/sitemap.xml`,
      `${origin}/collections/events/sitemap.xml`,
      `${origin}/gallery/images/sitemap.xml`,
    ],
  };
}
