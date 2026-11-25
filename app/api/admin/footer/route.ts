import { revalidatePath } from "next/cache";
import { FOOTER_SLUG } from "@/lib/cms/homepage/content";
import { FOOTER_COMPONENT } from "@/lib/cms/homepage/registry";
import { createCmsDocumentHandlers } from "@/lib/cms/homepage/store";

/**
 * Shared site footer CMS API (Global Components › Footer).
 * Permission `cms.pages.write`. Same contract as /api/admin/homepage, but the document is exactly
 * one visible `footer` component and it is saved and published independently of the homepage.
 * Publishing refreshes every page under the root layout (the footer is in app/(site)/layout.tsx);
 * unpublishing restores the original built-in footer.
 */
export const runtime = "nodejs";

const handlers = createCmsDocumentHandlers({
  slug: FOOTER_SLUG,
  title: "Site footer",
  noun: "footer",
  entityType: "cms_footer",
  components: [FOOTER_COMPONENT],
  maxSections: 1,
  refineSections: (sections, addIssue) => {
    if (sections.length !== 1 || sections[0].type !== "footer") addIssue("The footer must be exactly one footer component");
    else if (!sections[0].visible) addIssue("The shared footer cannot be hidden");
  },
  revalidate: () => revalidatePath("/", "layout"),
});

export const GET = handlers.GET;
export const PUT = handlers.PUT;
