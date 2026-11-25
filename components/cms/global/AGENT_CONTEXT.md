# Directory: components/cms/global

Primary Purpose: Editors for the global website components that render outside individual CMS pages (Global Components › Navbar and Footer). Each is one independent CMS document, published on its own.

Permissions/Auth: Served only through `/admin/dashboard/global/navbar` and `/admin/dashboard/global/footer`, whose server pages require an authenticated admin with `cms.pages.write`. Reads and writes go to `/api/admin/navbar` and `/api/admin/footer`, which enforce authorization, Origin (CSRF) checks, validation, version conflicts and audit logging on their own.

### `GlobalComponentEditor.tsx`

Shared client editor screen: field list (`FieldEditor`), live preview of unsaved changes, Save Draft / Publish / Update / Unpublish, version history (load a saved version into the editor). Configured by `GlobalComponentEditorConfig` (`key` → `/api/admin/<key>`, test ids `global-<key>-status`, `global-<key>-preview`, `<key>-dirty-state`, select `#<key>-history`). Scrolling: the page is the only main scroll area; the action bar (`header[aria-label="<Noun> actions"]`) is sticky, the preview column is sticky on xl screens with one bounded scroll, and `scroll-padding-top` keeps focused fields clear of the bar. Below xl an Edit/Preview switch is shown.

### `GlobalFooterEditorClient.tsx`

Footer configuration of `GlobalComponentEditor` (`FOOTER_COMPONENT`, `FOOTER_DEFAULTS`, preview = `components/ui/Footer`). Keeps every label and test id the Footer tests use. It does not load or mutate homepage data.

### `GlobalNavbarEditorClient.tsx`

Navbar configuration of `GlobalComponentEditor` (`NAVBAR_COMPONENT`, `NAVBAR_DEFAULTS`, preview = `NavbarPreview`).

### `NavbarPreview.tsx`

Draws the real `components/ui/Navbar` on a 1280px stage scaled to the preview column (a transformed box, so the Navbar's fixed elements stay inside it); dropdowns open on hover/click.

- **Responsive polish (2026-11-25):** `GlobalComponentEditorConfig.previewDesktopMinWidth` (opt-in; Footer = 960): from lg up the preview renders on a canvas at least that wide inside the existing scroll area (the Footer uses viewport breakpoints, so a 594–705px pane at 1280–1440 squeezed its desktop layout). Navbar editor unchanged.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 4 source file(s) in `components/cms/global/`. Paths are repo-relative; `(type)` = `import type` only.

### `GlobalComponentEditor.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/AdminFeedbackProvider.tsx`, `components/cms/pages/FieldEditor.tsx`, `lib/cms/homepage/content.ts`, `lib/cms/homepage/registry.ts` (type)
- Packages: `lucide-react`, `next/link`, `next/navigation`, `react`
- Consumers (2): `components/cms/global/GlobalFooterEditorClient.tsx`, `components/cms/global/GlobalNavbarEditorClient.tsx`
- Fetches: `GET /api/admin/:param` -> `app/api/admin/blog-authors/route.ts`; `GET /api/admin/:param` -> `app/api/admin/blog-authors/route.ts`; `PUT /api/admin/:param` -> `app/api/admin/footer/route.ts`; `GET /api/admin/:param` -> `app/api/admin/blog-authors/route.ts`; `GET /api/admin/:param` -> `app/api/admin/blog-authors/route.ts`

### `GlobalFooterEditorClient.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/global/GlobalComponentEditor.tsx`, `components/ui/Footer.tsx`, `components/ui/footerContent.ts`, `lib/cms/homepage/registry.ts`
- Consumers (1): `app/admin/dashboard/global/footer/page.tsx`

### `GlobalNavbarEditorClient.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/global/GlobalComponentEditor.tsx`, `components/cms/global/NavbarPreview.tsx`, `components/ui/navbarContent.ts`, `lib/cms/homepage/registry.ts`
- Consumers (1): `app/admin/dashboard/global/navbar/page.tsx`

### `NavbarPreview.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/Navbar.tsx`, `components/ui/navbarContent.ts` (type)
- Packages: `react`
- Consumers (1): `components/cms/global/GlobalNavbarEditorClient.tsx`

<!-- graph:generated:end -->
