/**
 * Browser-side helper shared by every CMS upload control (Media Library, MediaPicker). It only sends the file and
 * reports progress; validation and optimisation happen on the server (lib/cms/image-optimizer.ts), once.
 */

/** File types the upload endpoint accepts (the server still checks the real contents). */
export const CMS_UPLOAD_ACCEPT_IMAGES = "image/jpeg,image/png,image/webp,image/avif,image/gif,image/svg+xml";
export const CMS_UPLOAD_ACCEPT_ALL = `${CMS_UPLOAD_ACCEPT_IMAGES},application/pdf`;

export type UploadOptimization = {
  action: "optimized" | "resized" | "kept-original" | "sanitized";
  originalSize: number; optimizedSize: number; savedBytes: number; savedPercent: number;
  format: string; originalFormat: string; width: number; height: number; psnr: number | null; durationMs: number;
};
export type UploadedMedia = { id: string; fileUrl: string; fileName: string; altText: string; mimeType: string | null; fileSize: number | null; width?: number | null; height?: number | null };
export type UploadResult = { data: UploadedMedia; optimization: UploadOptimization | null };
export type UploadProgress = { phase: "uploading" | "processing"; percent: number };

/**
 * Where an image is used, guessed from the field label ("Logo", "Flag", "Banner image", …). It only chooses the
 * maximum served size; anything unrecognised gets the general profile.
 */
export function inferImageUsage(label: string): string {
  const text = label.toLowerCase();
  if (/logo/.test(text)) return "logo";
  if (/flag/.test(text)) return "flag";
  if (/icon/.test(text)) return "icon";
  if (/thumb/.test(text)) return "thumbnail";
  if (/hero|banner/.test(text)) return "hero";
  if (/background|\bbg\b|cover/.test(text)) return "background";
  if (/gallery|photo/.test(text)) return "gallery";
  if (/event/.test(text)) return "event";
  if (/card|featured/.test(text)) return "card";
  return "general";
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return "—";
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** One line for the upload notice, e.g. "Optimised: 4.6 MB → 153 KB (96.7% smaller), WebP 2560×1920". */
export function describeOptimization(result: UploadOptimization | null): string {
  if (!result) return "Uploaded.";
  const size = `${result.width}×${result.height}`;
  if (result.action === "kept-original") return `Uploaded ${formatBytes(result.originalSize)} — already optimised, kept unchanged (${result.format.toUpperCase()} ${size}).`;
  if (result.action === "sanitized") return `Uploaded ${formatBytes(result.originalSize)} — SVG checked and kept unchanged (${size}).`;
  return `Optimised: ${formatBytes(result.originalSize)} → ${formatBytes(result.optimizedSize)} (${result.savedPercent}% smaller), ${result.format.toUpperCase()} ${size}.`;
}

/** POST /api/admin/media with upload progress (fetch cannot report upload progress). */
export function uploadCmsMedia(form: FormData, onProgress?: (progress: UploadProgress) => void): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/admin/media");
    request.responseType = "json";
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.({ phase: "uploading", percent: Math.min(100, Math.round((event.loaded / event.total) * 100)) });
    };
    // Bytes sent: the server now validates and optimises the image.
    request.upload.onload = () => onProgress?.({ phase: "processing", percent: 100 });
    request.onerror = () => reject(new Error("Upload failed: the connection was interrupted"));
    request.ontimeout = () => reject(new Error("Upload timed out"));
    request.onload = () => {
      const payload = request.response as { data?: UploadedMedia; optimization?: UploadOptimization | null; error?: { message?: string } } | null;
      if (request.status === 401) return reject(new Error("Your session has expired. Sign in again to upload."));
      if (request.status < 200 || request.status >= 300 || !payload?.data) {
        return reject(new Error(payload?.error?.message ?? `Upload failed (${request.status})`));
      }
      resolve({ data: payload.data, optimization: payload.optimization ?? null });
    };
    request.send(form);
  });
}
