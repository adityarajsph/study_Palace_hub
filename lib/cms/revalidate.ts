import { revalidatePath } from "next/cache";
import type { ContentType } from "@/types/types";

/** Drop the cached public pages so a CMS save shows up immediately. */
export function revalidatePublicPage(type: ContentType, slug: string) {
  revalidatePath(`/${type}/${slug}`);
  // the Countries page lists published country entries
  if (type === "countries") revalidatePath("/countries");
}
