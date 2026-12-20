# Directory: components/cms/media

Admin-only media library interface. `MediaLibraryClient.tsx` uploads supported
images, searches and filters file metadata, previews images, copies URLs, edits
name/alt/caption/folder metadata, and confirms deletion. It calls protected
`/api/admin/media` endpoints; server routes validate bytes and references and
use the storage adapter in `lib/cms/storage.ts`. It does not access PostgreSQL
directly.

## Update 2026-11-14: upload helper

- `uploadMedia.ts` — browser helper shared by `MediaLibraryClient` and `records/MediaPicker`: `uploadCmsMedia(form, onProgress)` (XMLHttpRequest for upload progress, then a "processing" phase while the server optimises), `describeOptimization()` (one-line savings notice), `inferImageUsage(label)` (logo/flag/icon/hero/background/gallery/event/card/general from the field label), accepted MIME lists. No compression happens in the browser.
- `MediaLibraryClient.tsx` — upload button shows "Uploading n%…" / "Optimising…", the notice reports original → optimised size; grid uses the optimiser thumbnail (`thumbUrl`) with dimensions; details show original vs optimised size.

## Update 2026-12-20: image size guidance

- `ImageSizeHint.tsx` — informational box under every CMS image picker (`records/MediaPicker`, and the candidate in `gallery/GalleryReplaceImage`): the destination field's recommended pixel size (from `lib/cms/image-guidance.ts`) before upload, then the chosen image's real pixel size (browser `naturalWidth/Height` of the stored URL, keyed by src so a replacement never shows the previous size) and a plain-language comparison. Never crops, resizes or blocks uploads. Field-by-field derivation: `docs/cms-image-dimensions.md`.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 3 source file(s) in `components/cms/media/`. Paths are repo-relative; `(type)` = `import type` only.

### `ImageSizeHint.tsx`
- Runtime: client · Kind: module
- Dependencies: `lib/cms/image-guidance.ts`
- Packages: `react`
- Consumers (2): `components/cms/gallery/GalleryReplaceImage.tsx`, `components/cms/records/MediaPicker.tsx`

### `MediaLibraryClient.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/media/uploadMedia.ts`
- Packages: `next/image`, `next/navigation`, `react`
- Consumers (1): `app/admin/dashboard/media/page.tsx`
- Fetches: `GET /api/admin/media` -> `app/api/admin/media/route.ts`; `PATCH /api/admin/media/:param` -> `app/api/admin/media/[id]/route.ts`; `DELETE /api/admin/media/:param` -> `app/api/admin/media/[id]/route.ts`; `POST /api/admin/media/:param/restore` -> `app/api/admin/media/[id]/restore/route.ts`; `POST /api/admin/media/:param/purge` -> `app/api/admin/media/[id]/purge/route.ts`

### `uploadMedia.ts`
- Runtime: shared · Kind: module
- Consumers (7): `components/cms/gallery/GalleryComponentSettings.tsx`, `components/cms/gallery/GalleryPhotoPanel.tsx`, `components/cms/gallery/GalleryReplaceImage.tsx`, `components/cms/gallery/galleryUpload.ts`, `components/cms/media/MediaLibraryClient.tsx`, `components/cms/pages/FieldEditor.tsx`, `components/cms/records/MediaPicker.tsx`
- Fetches: `POST /api/admin/media/upload-authorization` -> `app/api/admin/media/upload-authorization/route.ts`

<!-- graph:generated:end -->
