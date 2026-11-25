import { revalidatePath } from "next/cache";
import { NAVBAR_SLUG } from "@/lib/cms/homepage/content";
import { NAVBAR_COMPONENT } from "@/lib/cms/homepage/registry";
import { createCmsDocumentHandlers } from "@/lib/cms/homepage/store";

/**
 * Shared site navbar CMS API (Global Components › Navbar).
 * Permission `cms.pages.write`. Same contract as /api/admin/footer: exactly one visible `navbar`
 * component, saved and published independently of every other document. Publishing refreshes every
 * page under the root layout (the navbar is in app/(site)/layout.tsx); unpublishing restores the
 * original built-in navbar. Public navigation may never point at admin, API or build paths.
 */
export const runtime = "nodejs";

const BLOCKED_PATH = /^\/(?:admin|api|_next)(?:[/?#]|$)/i;

function navbarLinkProblems(data: Record<string, unknown>): string[] {
  const problems: string[] = [];
  const check = (where: string, value: unknown) => {
    if (typeof value === "string" && BLOCKED_PATH.test(value.trim())) problems.push(`${where}: admin, API and build paths cannot be used in the public navigation`);
  };
  const rows = (key: string) => (Array.isArray(data[key]) ? data[key] as Array<Record<string, unknown>> : []);
  rows("links").forEach((row, index) => check(`Navigation link ${index + 1}`, row?.href));
  for (const [key, name] of [["aboutItems", "About Us link"], ["collectionsItems", "Collections link"], ["galleryItems", "Gallery link"]] as const) {
    rows(key).forEach((row, index) => check(`${name} ${index + 1}`, row?.href));
  }
  check("Contact button destination", data.contactHref);
  if (rows("links").length > 0 && rows("links").every((row) => row?.hidden === true)) problems.push("Show at least one navigation link");
  for (const [index, row] of rows("links").entries()) {
    if (row?.hidden !== true && typeof row?.label === "string" && row.label.trim() === "") problems.push(`Navigation link ${index + 1}: a visible link needs a label`);
    if (row?.hidden !== true && typeof row?.href === "string" && row.href.trim() === "") problems.push(`Navigation link ${index + 1}: a visible link needs a destination`);
  }
  return problems;
}

const handlers = createCmsDocumentHandlers({
  slug: NAVBAR_SLUG,
  title: "Site navbar",
  noun: "navbar",
  entityType: "cms_navbar",
  components: [NAVBAR_COMPONENT],
  maxSections: 1,
  refineSections: (sections, addIssue) => {
    if (sections.length !== 1 || sections[0].type !== "navbar") { addIssue("The navbar must be exactly one navbar component"); return; }
    if (!sections[0].visible) addIssue("The shared navbar cannot be hidden");
    for (const problem of navbarLinkProblems(sections[0].data)) addIssue(problem);
  },
  revalidate: () => revalidatePath("/", "layout"),
});

export const GET = handlers.GET;
export const PUT = handlers.PUT;
