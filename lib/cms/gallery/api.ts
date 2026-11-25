/** Shared helpers of the Image Gallery admin API and public pages: identifiers, workflow responses, cache invalidation. */
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { apiError } from "@/lib/cms/auth";
import { albumPath, type AlbumResult, type GalleryFailure } from "@/lib/cms/gallery/workflow";

export const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** Public pages that show albums. Called after every change that can alter what visitors see. */
export function revalidateGalleryPaths(slugs: Array<string | null | undefined> = []) {
  revalidatePath("/gallery/images");
  revalidatePath("/gallery/images/[slug]", "page");
  revalidatePath("/gallery/images/sitemap.xml");
  for (const slug of new Set(slugs.filter((slug): slug is string => Boolean(slug)))) { revalidatePath(albumPath(slug)); revalidatePath(`/gallery/images/${slug}`); }
  revalidatePath("/sitemap.xml");
}

export function failureResponse(result: GalleryFailure) {
  return apiError(result.message, result.status, result.issues ? { issues: result.issues } : undefined);
}

/** Converts an album workflow result into the standard JSON response. */
export function albumResponse(result: AlbumResult, extra?: Record<string, unknown>) {
  if (result.ok === false) return failureResponse(result);
  revalidateGalleryPaths([result.row.slug, result.previousSlug]);
  return NextResponse.json({ data: result.row, ...extra });
}
