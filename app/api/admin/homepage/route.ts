import { revalidatePath } from "next/cache";
import { HOMEPAGE_SLUG } from "@/lib/cms/homepage/content";
import { HOME_COMPONENTS } from "@/lib/cms/homepage/registry";
import { createCmsDocumentHandlers } from "@/lib/cms/homepage/store";

/**
 * Homepage CMS API (Main Page). Permission `cms.pages.write`.
 * GET            -> page status, latest saved snapshot, version
 * GET ?versions  -> version history (number, status, date, component count)
 * GET ?version=N -> one saved snapshot (to restore removed components)
 * PUT { action: draft | publish | unpublish, expectedVersion, sections? }
 * Drafts never change the public homepage; publishing replaces it atomically; unpublishing brings
 * back the original built-in homepage (the site never goes blank). Storage: lib/cms/homepage/store.ts.
 */
export const runtime = "nodejs";

const handlers = createCmsDocumentHandlers({
  slug: HOMEPAGE_SLUG,
  title: "Homepage",
  noun: "homepage",
  entityType: "cms_homepage",
  components: HOME_COMPONENTS,
  maxSections: 60,
  revalidate: () => revalidatePath("/"),
});

export const GET = handlers.GET;
export const PUT = handlers.PUT;
