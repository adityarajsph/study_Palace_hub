# COMPONENT_MAP.md — component inventory

Generated 2026-11-18. Verified against `components/**` (237 files) and `graph/repo-graph.md`
fan-in data. Fan-in = direct importers (blast radius when modified — always run
`npm run graph -- --file <path>` before changing a high fan-in file).

## High fan-in shared components (modify with care)

Testimonials Tap Bridge (`components/homepage/TestimonialsSection.tsx`, 2026-11-23): named native temporary play/pause button; focus transfers to its iframe before hiding, or the carousel Next button during cleanup. Timeout preserves a keyboard-focused bridge until activation/blur. The moved-frame input window and player identity are unchanged. Verification: `work/TAP_BRIDGE_FOCUS_REPORT.md`.

| Component | Path | Purpose | Fan-in | Blast radius |
|---|---|---|---|---|
| `OptionalImage` | `components/ui/OptionalImage.tsx` | next/image wrapper with graceful empty fallback | 64 | nearly every public + CMS component |
| `Button` | `components/ui/Button.tsx` | generic button | 37 | repo-wide |
| `PageBanner` | `components/ui/PageBanner.tsx` | page hero banner; exports `DEFAULT_CONTENT` consumed by CMS field specs | 17 | 12+ public pages + CMS field specs |
| `AdminFeedbackProvider` | `components/cms/AdminFeedbackProvider.tsx` | shared toast (`notify`) + promise confirm (`confirm({title,message,danger})`) via `FeedbackContext`; mounted in `app/admin/layout.tsx` | 29 | every admin editor — **the shared notification + confirmation system** (no separate NotificationProvider/ConfirmProvider exist) |
| `Navbar` + `navbarContent.ts` | `components/ui/Navbar.tsx` | global navbar; `NAVBAR_DEFAULTS` seeds CMS doc `__navbar` | 2 | rendered once in `app/(site)/layout.tsx` — affects every public page |
| `Footer` + `footerContent.ts` | `components/ui/Footer.tsx` | global footer; `FOOTER_DEFAULTS` seeds `__footer` | 3 | every public page |
| `Faq` | `components/ui/Faq.tsx` | CMS-editable accordion | 8 | FAQ-bearing pages |
| `searchbar` | `components/ui/searchbar.tsx` | hero search; registry type `search-bar` | 4 | homepage + CMS |
| `MediaPicker` | `components/cms/records/MediaPicker.tsx` | shared media selection across editors | 14 | all CMS editors with images |
| `uploadMedia` (`uploadCmsMedia`) | `components/cms/media/uploadMedia.ts` | shared upload helper | many | all editors uploading files |
| `SitePageRenderer` | `components/site-pages/SitePageRenderer.tsx` | public+editor renderer for website pages | 15 | all CMS-managed site pages |
| `HomePageRenderer` | `components/homepage/HomePageRenderer.tsx` | public+editor renderer for homepage sections | — | homepage + editor |
| `univLayoutPreview` | `components/cms/univLayoutPreview.tsx` | shared university layout for builder canvas, dashboard preview AND public route | — | university pages |

## Shared CMS primitives

- `components/cms/smallerComponents.tsx` — `SectionLabel`, `StatusBadge`, `Card`, `Field`.
- `components/cms/AdminPageHeader.tsx` — breadcrumb/title/actions header.
- `components/cms/AdminSidebar.tsx` + `WebsitePagesNav.tsx` — admin navigation; `WebsitePagesNav` mirrors public navbar order.
- `components/cms/sectionFieldSchemas.ts`, `previewSection.tsx`, `sectionHitbox.tsx`, `liveSectionEditor.tsx` — legacy live-route click-to-edit editor (consumes `store/cmsStore.ts` Zustand: `selectedCountry/selectedUniversity/activeSection/overrides/editRequest`; FE-only, never persisted).

## Per-feature groups (one-off sections; each exports `DEFAULT_CONTENT` consumed by a field spec in `lib/cms/homepage/fields/*` or `lib/cms/site-pages/fields/*`)

| Folder | Contents |
|---|---|
| `components/homepage/` | 19 homepage sections incl. `HomePageRenderer`, `GloballyRecognizedUniversities`, `univCard` (⚠ 2-file import cycle — see DEPENDENCY_GRAPH), `MBBSHeroSection` (orphan) |
| `components/site-pages/` | `SitePageRenderer` + website-page renderers |
| `components/countries/` | country page sections and shared university directory cards (+ `mbbs-russia/durationSection.tsx` orphan) |
| `components/universities/` | 13 renderers wired in `components/cms/universitySectionRegistry.tsx`; shared `UniversityNavigationLink` pending-route UI; `inheritedContent.ts` (server-side); `sections.tsx` orphan |
| `components/events/`, `gallery/`, `collections/`, `blog-details/`, `brochures/`, `contact-us/`, `about-us/`, `career/`, `services/`, `partner-with-us/`, `images/`, `videos/`, `web-stories/` | public sections; `web-stories` is a hardcoded placeholder (no CMS module) |
| `components/seo/` | `JsonLd.tsx`, `ServerScript.tsx` — structured data |
| `components/leads/` | `useLeadSubmit.ts`, `LeadSourceTracker.tsx`, `leadCta` — public lead capture |
| `components/auth/`, `admin/` | legacy `AuthForm`; admin `LoginForm` |

## CMS editors (components/cms/**)

| Module | Editor files (components/cms/…) | Public renderer counterpart |
|---|---|---|
| Homepage (Main Page) | `pages/CmsPageEditor.tsx` + `homepage/HomepageEditorClient.tsx` | `HomePageRenderer.tsx` |
| Global Navbar / Footer | `global/GlobalNavbarEditorClient.tsx`, `GlobalFooterEditorClient.tsx`, `GlobalComponentEditor.tsx`, `NavbarPreview.tsx` | `ui/Navbar.tsx`, `ui/Footer.tsx` |
| Website Pages | `pages/SitePageEditorClient.tsx`, `pages/FieldEditor.tsx`, `pages/CardImageEditors.tsx`, `SharedEventsContext.tsx` | `SitePageRenderer.tsx` |
| Countries | `records/CountryPageEditorClient.tsx`, `countryRecordsClient.tsx` (orphan), under `records/UniversityWorkspaceShell.tsx` (fan-in 16) | legacy country components |
| Universities | `records/UniversityPageBuilderClient.tsx`, `UniversitySectionSettings.tsx`, `UniversityComponentLibrary.tsx` | `cms/univLayoutPreview.tsx` (`mode="public"`) |
| Legacy posts | `records/postsClient.tsx`, `PostWorkspace.tsx`, `PostSectionBuilder.tsx`, `RichContentEditor.tsx`, `StructuredContent.tsx` | `cms/public/PostPublicView.tsx` |
| Blogs | `records/blog/*` (23 files: `BlogDashboard`, `BlogManagementClient`, `BlogPostDesigner`, `BlogPublishPanel`, `BlogSeoPanel`, `BlogTaxonomyManager`, `RichTextEditorV2`, `BlogRedirectsManager`, `blogApi.ts`, …) | `lib/cms/blogs/public.ts` readers |
| Events | `events/EventsDashboard.tsx`, `EventPageBuilder.tsx`, `EventFieldEditor.tsx`, `EventRegistrations.tsx` | `components/events/*` |
| Gallery | `gallery/GalleryAlbumsDashboard.tsx`, `GalleryAlbumBuilder.tsx`, `GalleryPhotoPanel.tsx`, `GalleryReplaceImage.tsx`, `GalleryCategoriesManager.tsx` | `components/gallery/*` |
| Media Library | `media/MediaLibraryClient.tsx` | n/a (server-side URLs) |
| Leads | `leads/LeadsClient.tsx` | n/a (admin-only) |

## University component types (validated allowlist in `lib/cms/validation.ts`)

`hero`, `overview`, `accreditation`, `fmge-classes`, `why-choose-us`, `eligibility`,
`mbbs-duration`, `admission-process`, `documents`, `benefits`, `fees-structure`, `faculty`,
`hostel-facilities`, `events`, `testimonials`, `faq`, `image-gallery`, `free-counselling`
— 13 renderers wired in `components/universities/` via `components/cms/universitySectionRegistry.tsx`.

## Registries (editor ↔ renderer glue)

- `lib/cms/homepage/registry.ts` (19 homepage components, fan-in 12→89 transitive)
- `lib/cms/site-pages/registry.ts` (15 website pages with default component instances)
- `components/cms/universitySectionRegistry.tsx` + `components/cms/sectionOptions.ts`
- `components/cms/records/blog/*` template registry via `lib/cms/blogs/starter-templates.ts`

## Orphan components (no importers — verify before deleting)

`components/blog-details/*` (5 files), `components/cms/template.tsx`,
`components/cms/records/countryRecordsClient.tsx`, `components/homepage/MBBSHeroSection.tsx`,
`components/images/EventDescription.tsx`, `EventGalleryGrid.tsx`,
`components/partner-with-us/WhyPartnerWithUs.tsx`, `components/ui/eligibilityCard.tsx`,
`components/universities/sections.tsx`, `components/countries/mbbs-russia/durationSection.tsx`
— full list generated in `graph/repo-graph.md` §Orphans.

Single active YouTube playback (2026-11-20): `CoordinatedVideoFrame` preserves iframe attributes and uses the official IFrame API; `lib/video-playback.ts` owns one browser-scoped loader and coordinator. Only ready players register. PLAYING pauses other playing/buffering instances without seeking. Existing public and CMS renderers share this behavior. No native video elements were found. Vimeo embeds remain unchanged.

## Testimonial touch playback

`components/ui/threeDCarousel.tsx` switches cards instantly for coarse pointers and reduced-motion preference; fine-pointer desktop navigation retains its animation. This avoids the reproduced first-tap loss on recently moved YouTube iframes. Native players, stable slide keys, layout, and pause coordination are preserved.

Big News (2026-11-24): `components/homepage/BigNewsSection.tsx` uses full-image contain fitting, content-driven story/card/footer heights, and container-width stacking/swipes. Its public and CMS prop contracts are unchanged. See `work/big-news-responsive/REPORT.md`.
