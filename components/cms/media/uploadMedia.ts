/**
 * Browser-side helper shared by every CMS upload control (Media Library, MediaPicker, gallery). It asks the server how
 * to send the file (lib/cms/media-service.ts, app/api/admin/media/upload-authorization), then either posts it to the
 * server (local/S3 drivers) or sends it straight to Cloudinary with the server-signed fields and registers it
 * (Cloudinary driver). Validation and optimisation happen on the server; the browser only reports progress.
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

/** Step 1 answer: "proxy" posts the file to the server; "direct" uploads it to Cloudinary with the signed fields. */
export type UploadAuthorization =
  | { mode: "proxy"; referenceCount: number }
  | { mode: "direct"; intentId: string; uploadUrl: string; fields: Record<string, string>; referenceCount: number; expiresInSeconds: number };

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

const messageOf = (payload: unknown, status: number) => {
  const text = (payload as { error?: { message?: unknown } } | null)?.error?.message;
  return typeof text === "string" ? text : `Request failed (${status})`;
};

/** XHR wrapper: fetch cannot report upload progress. Resolves with the status and parsed JSON (or null). */
function send(url: string, body: FormData | string, headers: Record<string, string>, onUpload?: (percent: number) => void): Promise<{ status: number; payload: unknown }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.responseType = "json";
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onUpload?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    };
    request.onerror = () => reject(new Error("Upload failed: the connection was interrupted"));
    request.ontimeout = () => reject(new Error("Upload timed out"));
    request.onload = () => resolve({ status: request.status, payload: request.response ?? null });
    request.send(body);
  });
}

/**
 * Step 1: the server decides how the file travels and reports how many places a replacement would change. For the
 * Cloudinary driver this also issues the single-use upload authorisation (and its signed fields).
 */
export async function authorizeCmsUpload(file: File, options: { folder: string; usage?: string; replaceMediaId?: string }): Promise<UploadAuthorization> {
  const response = await fetch("/api/admin/media/upload-authorization", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({
      fileName: file.name, mimeType: file.type, size: file.size, folder: options.folder,
      ...(options.usage ? { usage: options.usage } : {}), ...(options.replaceMediaId ? { replaceMediaId: options.replaceMediaId } : {}),
    }),
  });
  const payload = await response.json().catch(() => null);
  if (response.status === 401) throw new Error("Your session has expired. Sign in again to upload.");
  if (!response.ok) throw new Error(messageOf(payload, response.status));
  return payload as UploadAuthorization;
}

/** Step 2 + 3: sends the bytes (server or Cloudinary staging) and registers the media. */
export async function performCmsUpload(auth: UploadAuthorization, form: FormData, onProgress?: (progress: UploadProgress) => void): Promise<UploadResult> {
  const file = form.get("file");
  if (!(file instanceof File)) throw new Error("Choose an image to upload");
  if (auth.mode === "proxy") {
    const { status, payload } = await send("/api/admin/media", form, {}, (percent) => onProgress?.({ phase: "uploading", percent }));
    // Bytes sent: the server now validates and optimises the image.
    onProgress?.({ phase: "processing", percent: 100 });
    const body = payload as { data?: UploadedMedia; optimization?: UploadOptimization | null } | null;
    if (status === 401) throw new Error("Your session has expired. Sign in again to upload.");
    if (status < 200 || status >= 300 || !body?.data) throw new Error(messageOf(payload, status));
    return { data: body.data, optimization: body.optimization ?? null };
  }

  // Direct: the browser sends the file to Cloudinary's staging area with the server-signed fields only.
  const cloudForm = new FormData();
  for (const [name, value] of Object.entries(auth.fields)) cloudForm.set(name, value);
  cloudForm.set("file", file);
  const upload = await send(auth.uploadUrl, cloudForm, {}, (percent) => onProgress?.({ phase: "uploading", percent }));
  if (upload.status < 200 || upload.status >= 300) throw new Error(`Upload to storage failed (HTTP ${upload.status}). Try again.`);
  onProgress?.({ phase: "processing", percent: 100 });
  // Registration: the server reads the staged file back, verifies it and stores the optimised media.
  const { status, payload } = await send("/api/admin/media/upload-registration", JSON.stringify({
    intentId: auth.intentId,
    originalName: file.name,
    altText: String(form.get("altText") ?? ""),
    caption: String(form.get("caption") ?? ""),
    // Only checked for a replacement: the count the administrator confirmed (the server re-counts under lock).
    expectedReferenceCount: auth.referenceCount,
  }), { "Content-Type": "application/json" });
  if (status === 401) throw new Error("Your session has expired. Sign in again to upload.");
  const body = payload as { data?: UploadedMedia; optimization?: UploadOptimization | null } | null;
  if (status < 200 || status >= 300 || !body?.data) throw new Error(messageOf(payload, status));
  return { data: body.data, optimization: body.optimization ?? null };
}

/** POST /api/admin/media (or the direct flow) with upload progress. `auth` may be supplied when already authorised. */
export async function uploadCmsMedia(form: FormData, onProgress?: (progress: UploadProgress) => void, auth?: UploadAuthorization): Promise<UploadResult> {
  const file = form.get("file");
  if (!(file instanceof File)) throw new Error("Choose an image to upload");
  const authorization = auth ?? await authorizeCmsUpload(file, {
    folder: String(form.get("folder") ?? "/"),
    usage: String(form.get("usage") ?? "") || undefined,
    replaceMediaId: String(form.get("replaceMediaId") ?? "") || undefined,
  });
  return performCmsUpload(authorization, form, onProgress);
}
