/**
 * Bulk image upload for the Gallery builder. Each file goes through the existing Media Library endpoint (validation,
 * optimisation and cms_media registration happen there). Files run two at a time; each success is handed to the caller
 * at once, so a failure of one file never removes the photographs that already uploaded.
 */
import { uploadCmsMedia, type UploadProgress } from "@/components/cms/media/uploadMedia";
import { altFromName, photoFromMedia, type MediaRecord } from "@/components/cms/gallery/galleryPhotoSources";
import type { GalleryPhoto } from "@/lib/cms/gallery/model";

export type UploadEntry = { key: string; name: string; status: "queued" | "uploading" | "done" | "failed"; percent: number; error: string };

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const CONCURRENCY = 2;

/** Album photograph folder (Media Library rule: nested names, at most 48 characters per segment). */
export function albumFolder(categorySlug: string, slug: string): string {
  const segment = (value: string) => value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "album";
  return `/gallery/images/${segment(categorySlug)}/${segment(slug || "draft")}/`;
}

/** Problem with a file before upload, or null when it may be uploaded. */
export function fileProblem(file: File): string | null {
  if (!file.type.startsWith("image/")) return `“${file.name}” is not an image.`;
  if (file.size < 1 || file.size > MAX_UPLOAD_BYTES) return `“${file.name}” is larger than 10 MB.`;
  return null;
}

/**
 * Uploads the files. `onUpdate` reports per-file state; `onPhoto` receives each photograph as soon as it is registered.
 * `cancelled.current` stops files that have not started yet (files already uploading finish).
 */
export async function uploadGalleryImages(
  files: File[],
  folder: string,
  handlers: {
    onUpdate: (key: string, patch: Partial<UploadEntry>) => void;
    onPhoto: (photo: GalleryPhoto, key: string) => void;
  },
  isCancelled: () => boolean,
): Promise<void> {
  const jobs = files.map((file) => ({ file, key: crypto.randomUUID() }));
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      if (isCancelled()) return;
      const job = jobs[next];
      next += 1;
      const { file, key } = job;
      const problem = fileProblem(file);
      if (problem) { handlers.onUpdate(key, { status: "failed", error: problem }); continue; }
      handlers.onUpdate(key, { status: "uploading", percent: 0, error: "" });
      try {
        const form = new FormData();
        form.set("file", file);
        form.set("folder", folder);
        form.set("altText", altFromName(file.name));
        form.set("caption", "");
        form.set("usage", "gallery");
        const result = await uploadCmsMedia(form, (progress: UploadProgress) => handlers.onUpdate(key, { percent: progress.percent }));
        handlers.onPhoto(photoFromMedia(result.data as unknown as MediaRecord, altFromName(file.name)), key);
        handlers.onUpdate(key, { status: "done", percent: 100 });
      } catch (cause) {
        handlers.onUpdate(key, { status: "failed", error: cause instanceof Error ? cause.message : "Upload failed" });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, worker));
  if (isCancelled()) {
    // Files that never started are reported as cancelled; nothing was added for them.
    for (const job of jobs.slice(next)) handlers.onUpdate(job.key, { status: "failed", error: "Cancelled before upload. Nothing was added." });
  }
}
