# Directory: components/site-pages

Primary Purpose: Rendering of the Website Pages CMS (every Navbar page edited in the shared page editor, plus the Legal & Information pages).

Permissions/Auth: Public renderers. Content comes only from published CMS versions (`lib/cms/site-pages/page.ts`); drafts are shown only in the admin editor and its authenticated preview.

### `SitePageRenderer.tsx`

Client renderer of a Website Page from CMS sections with the page's original components (root element, wrappers, order); editor mode adds selectable frames. Type → component map includes `policy-content`.

### `DropCapIntro.tsx`

Heading with a drop-cap introduction (About Us and Our Services intros).

### `PolicyContent.tsx`

"Last updated" line and ordered sections (heading, rich text rendered by `components/cms/records/StructuredContent`, optional image) for Privacy Policy, Refund Policy and Social Awareness.

### `InformationPage.tsx`

Server component used by `app/(site)/privacy-policy`, `refund-policy` and `social-awareness`: the published version, or a neutral "This page is being prepared" notice linking to Contact Us; `informationPageMetadata` sets `noindex` until the page is published.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 4 source file(s) in `components/site-pages/`. Paths are repo-relative; `(type)` = `import type` only.

### `DropCapIntro.tsx`
- Runtime: shared · Kind: module
- Dependencies: `components/ui/HeadingOfCard.tsx`
- Packages: `react`
- Consumers (2): `app/(site)/about-us/services/page.tsx`, `components/site-pages/SitePageRenderer.tsx`

### `InformationPage.tsx`
- Runtime: shared · Kind: module
- Dependencies: `components/site-pages/SitePageRenderer.tsx`, `components/ui/PageBanner.tsx`, `lib/cms/site-pages/page.ts`, `lib/cms/site-pages/registry.ts`
- Packages: `next`, `next/link`
- Consumers (3): `app/(site)/privacy-policy/page.tsx`, `app/(site)/refund-policy/page.tsx`, `app/(site)/social-awareness/page.tsx`
- Assets: `/home/about-graduation.jpg`

### `PolicyContent.tsx`
- Runtime: shared · Kind: module
- Dependencies: `components/cms/records/StructuredContent.tsx`, `components/ui/OptionalImage.tsx`
- Packages: `@tiptap/core`
- Consumers (1): `components/site-pages/SitePageRenderer.tsx`

### `SitePageRenderer.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/about-us/AboutImageSection.tsx`, `components/about-us/AboutTextContent.tsx`, `components/about-us/ContactSection.tsx`, `components/about-us/MissionCoreValues.tsx`, `components/about-us/NationalPresence.tsx`, `components/about-us/QuoteBanner.tsx`, `components/about-us/lastsection.tsx`, `components/blog-details/BlogsGrid.tsx`, `components/brochures/BrochuresGrid.tsx`, `components/brochures/BrochuresIntro.tsx`, `components/career/JoinTeamSection.tsx`, `components/career/RecruitmentGrid.tsx`, `components/career/WelcomeBanner.tsx`, `components/cms/universitySectionRegistry.tsx`, `components/collections/PreviousEventsSection.tsx`, `components/collections/UpcomingEventsGrid.tsx`, `components/contact-us/ContactHeroBanner.tsx`, `components/countries/collegeCards.tsx`, `components/countries/countryCarousal.tsx`, `components/countries/russianUni.tsx`, `components/homepage/ExpertCounsellingSection.tsx`, `components/homepage/MBBSAbroadHero.tsx`, `components/homepage/MeetOurTeam.tsx`, `components/images/GalleryGrid.tsx`, `components/partner-with-us/BenefitsGallery.tsx`, `components/partner-with-us/ExclusiveUniversities.tsx`, `components/partner-with-us/PartnerBenefits.tsx`, `components/partner-with-us/PartnerContactSection.tsx`, `components/partner-with-us/PartnershipScope.tsx`, `components/services/AdmissionProcess.tsx`, `components/services/ServicesGrid.tsx`, `components/site-pages/DropCapIntro.tsx`, `components/site-pages/PolicyContent.tsx`, `components/ui/PageBanner.tsx`, `components/videos/VideoGrid.tsx`, `components/web-stories/WebStoriesCarousel.tsx`, `components/web-stories/WebStoriesViewer.tsx`, `lib/cms/homepage/content.ts` (type), `lib/cms/homepage/props.ts`, `lib/cms/site-pages/registry.ts`
- Packages: `react`
- Consumers (15): `app/(site)/about-us/career/page.tsx`, `app/(site)/about-us/partner-with-us/page.tsx`, `app/(site)/about-us/services/page.tsx`, `app/(site)/collections/blog/page.tsx`, `app/(site)/collections/brochures/page.tsx`, `app/(site)/collections/page.tsx`, `app/(site)/collections/upcoming-event/page.tsx`, `app/(site)/contact-us/page.tsx`, `app/(site)/countries/page.tsx`, `app/(site)/gallery/images/page.tsx`, `app/(site)/gallery/videos/page.tsx`, `app/(site)/web-stories/page.tsx`, `components/about-us/page.tsx`, `components/cms/pages/SitePageEditorClient.tsx`, `components/site-pages/InformationPage.tsx`

<!-- graph:generated:end -->
