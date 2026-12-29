import { revalidatePath } from "next/cache";
import type { ContentType } from "@/types/types";

/**
 * Drop every cached public page a country's active status decides: listings, country and university addresses (old and
 * root), country posts and the sitemap. Nothing under other sections (blog, events, gallery, …) is touched. The public
 * site renders at request time (app/(site)/layout.tsx); this keeps cached copies and client navigations in step.
 */
export function revalidateCountryVisibility() {
  for (const path of ["/", "/countries", "/universities", "/mbbs-abroad", "/posts", "/sitemap.xml"]) revalidatePath(path);
  for (const route of ["/[slug]", "/countries/[slug]", "/universities/[slug]", "/mbbs-abroad/[slug]", "/mbbs-abroad/[slug]/[universitySlug]", "/posts/[slug]"]) {
    revalidatePath(`/(site)${route}`, "page");
  }
}

/** Drop the cached public pages so a CMS save shows up immediately. */
export function revalidatePublicPage(type: ContentType, slug: string) {
  revalidatePath(`/${type}/${slug}`);
  // the Countries page lists published country entries
  if (type === "countries") revalidatePath("/countries");
}
