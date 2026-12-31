# CMS image fields — recommended upload sizes

Source of every recommendation shown under the CMS image pickers (`components/cms/media/ImageSizeHint.tsx`,
values in the field definitions via `lib/cms/image-guidance.ts`). Measured 2026-12-20 from the public components'
code (Tailwind classes, inline styles, `next/image` props, container widths, breakpoints). The boxes were read from
code, not yet confirmed by browser screenshots.

## Rule

1. **Rendered box**: the largest CSS box the public site draws the image in, across breakpoints. Full-width images
   are measured at a 1920 px wide viewport; `vh` heights at 1080 px.
2. **× 2** for high-resolution (retina) screens.
3. **Scaled down, keeping the shape**, to the upload optimiser's longest-edge limit for the field's usage
   (`lib/cms/image-optimizer.ts`: icon 256, flag 320, thumbnail 640, video-thumbnail 1280, logo 800, card/event 1600, gallery 2048,
   general/hero/background 2560). The usage comes from the picker's `usage` prop, or `inferImageUsage(label)`.
   Anything larger is reduced on upload anyway, so a larger recommendation could never be met.

"W px wide (any height)" means the site shows the image at its own shape (`h-auto`), so only the width matters.
When one image appears in several places, the largest placement sets the size, and the others are listed under Notes.

## A. Homepage (`lib/cms/homepage/fields/*`, renderers in `components/homepage/`, `components/ui/`)

| Section | Field | Rendered box (CSS px) | Recommended | Source of verification / notes |
|---|---|---:|---:|---|
| About section | Main image | 1042×819 | **2084 × 1638** | AboutSection.tsx:392, cover |
| Big News | Photo (slides) | 948×940 | **1896 × 1880** | BigNewsSection.tsx:408, contain (+ blurred backdrop) |
| Enroll Now | Bottom image | 1864×408 | **2560 × 560** | EnrollNowSection.tsx:248; 3728×816 capped to 2560 |
| Expert Counselling | Aeroplane image | ≈765 × natural | **1530 px wide** | ExpertCounsellingSection.tsx:147, h-auto |
| Expert Counselling | Graduation cap | 112×112 | **224 × 224** | ExpertCounsellingSection.tsx:176, contain |
| Footer | Social icon | 18×18 | **36 × 36** | Footer.tsx:284 |
| Freshers Party | Photo (top + bottom strips) | 340×280 | **680 × 560** | FreshersPartyHighlights.tsx:111 |
| Freshers Party | Video thumbnail | 808×465 | **1616 × 930** | :170; `video-thumbnail` profile stores up to 1280 px (see "Video thumbnails" below) |
| Freshers Party | Channel avatar | 36×36 | **72 × 72** | :221, circle |
| Globally Recognized Universities | Campus photo | 808×774 | **1616 × 1548** | GloballyRecognizedUniversities.tsx:298 |
| Globally Recognized Universities | University logo | Square box: up to 162 × 162 at 1920 (logoSize 163 on a 252 px card) | **326 × 326** (square, informational only) | univCard.tsx:54-70, `contain`; logo shape is kept, so wide logos letterbox |
| Hero banner | Background image | 1920×1080 (min) | **2560 × 1440** | HeroBanner.tsx:86, CSS cover at 100vh, anchored top-left |
| MBBS Abroad Hero | Background texture | 1920×618 | **2560 × 824** | MBBSAbroadHero.tsx:209, 10% opacity |
| MBBS Abroad Hero | Country photo | 338×277 | **676 × 554** | :412 |
| MBBS Abroad | Flag / icon | 48 × natural | **96 px wide** | MBBSAbroad.tsx:152, h-auto |
| MBBS Abroad | Card photo | 368×320 (768–1023 px) | **736 × 640** | :128; 1920 px view is 335×256 (same cover crop) |
| MBBS Countries | World map | 1920×777 | **2560 × 1036** | MBBSCountries.tsx:298, contain |
| Meet Our Team | Featured member photo | 645×806 (mobile, largest) | **1290 × 1612** | MeetOurTeam.tsx:81; desktop 473×670 |
| Meet Our Team | Member photo | 318×455 (mobile) | **636 × 910** | :81, ratio 0.7 |
| Navbar (global) | Logo | 221×46 | **442 × 92** | Navbar.tsx:712 |
| Partners marquee | Logo | ≈162×65 | **324 × 130** | Marquee.tsx:182, contain |
| Personalised Services | Icon image | ≈46×46 | **92 × 92** | PersonalisedServices.tsx:91, contain |
| Search section | Background image | 1920×540 | **2560 × 720** | SearchSection.tsx:163, 50vh |

## B. Website pages (`lib/cms/site-pages/fields/*`)

| Page / section | Field | Rendered box | Recommended | Source / notes |
|---|---|---:|---:|---|
| All pages – Page banner | Background image | 1920×972 (90vh, min) | **2560 × 1296** | ui/PageBanner.tsx:44 |
| About – Image section | Background photo | 1920×709 | **2560 × 945** | about-us/ImageComboBanner.tsx:180 |
| About – Image section | Framed photo | 1313×673 | **2048 × 1050** | :209; capped (gallery 2048) |
| About – Mission & values | Photo | 562×424 | **1124 × 848** | MissionCoreValues.tsx:53; phones use 16:10 |
| About – Quote banner | Opening / closing quote graphic | 140 / 138 × natural | **280 / 276 px wide** | QuoteBanner.tsx:41/55 |
| About – National presence | City photo | 607×135 (phones) | **1214 × 270** | ui/curveCard.tsx:62; desktop 310×135 |
| Contact / location pages | Graduation cap | 112×112 | **224 × 224** | ExpertCounsellingSection.tsx:176 |
| Services | Photo | 313×270 | **626 × 540** | services/ServicesGrid.tsx:271; shape changes on tablets/phones |
| Career – Welcome banner | Background photo | 1920×487 | **2560 × 649** | career/WelcomeBanner.tsx:29 |
| Career – Join team | Office photo | 1015×600 | **2030 × 1200** | JoinTeamSection.tsx:116 |
| Partner – Benefits | Icon desktop / phones | 56 / 44 | **112 × 112 / 88 × 88** | PartnerBenefits.tsx:192/122 |
| Partner – Scope | Icon desktop / phones | 48 / 40 | **96 × 96 / 80 × 80** | PartnershipScope.tsx:114/164 |
| Partner – Benefits gallery | Desktop tile photo | 541×542 centre; 260×260 sides | **1084 × 1084** | BenefitsGallery.tsx:226/114 (one field for all tiles) |
| Partner – Benefits gallery | Phone photo | ≈959×240 | **1918 × 480** | :288 |
| Partner – Contact | Photo | 802×365 | **1604 × 730** | PartnerContactSection.tsx:322 |
| Partner – Contact | Contact / social icons | 20×20 | **40 × 40** | :120/:142 |
| Partner – Exclusive universities | Logo desktop / phones | 172–175 / 80 | **350 × 350 / 160 × 160** | ExclusiveUniversities.tsx:210/265 |
| Collections – Upcoming events | Photo | 556×562 | **1112 × 1124** | UpcomingEventsGrid.tsx:63; phones ≈686×400 |
| Collections – Previous events | Photo | 417×556 (3:4) | **834 × 1112** | PreviousEventsSection.tsx:61; phones 2:1 |
| Blog listing (legacy grid) | Cover image | 1760×574 featured | **2560 × 835** | BlogsGrid.tsx:540; card 401×160, post header 960×411 |
| Blog listing | Author photo | 64×64 | **128 × 128** | ArticleHeader.tsx:70 |
| Blog listing | Body image | 850×478 | **1700 × 956** | ArticleBlocks.tsx:247 |
| Brochures intro | Collage top-left / bottom-left / centre-right | 251×215 / 233×236 / 229×252 | **502 × 430 / 466 × 472 / 458 × 504** | BrochuresIntro.tsx:174/189/204 |
| Brochures grid | Cover image | 531×332 | **1062 × 664** | BrochuresGrid.tsx:228 |
| Web stories | Story image | 1085×520 | **2170 × 1040** | WebStoriesViewer.tsx:97; carousel shows it at 1168×440 |
| Web stories | Logo (list) / logo (carousel) | 26 / 32 | **52 × 52 / 64 × 64** | WebStoriesViewer.tsx:175, WebStoriesCarousel.tsx:329 |
| Videos | Featured thumbnail | 1720×753 | **1920 × 840** | VideoGrid.tsx:187; `video-thumbnail` profile stores up to 1280 px |
| Videos | Thumbnail | 557×314 | **1114 × 627** | :293; `video-thumbnail` profile stores up to 1280 px |
| Contact – Hero | Background photo | 1920×420 | **2560 × 560** | ContactHeroBanner.tsx:37 |
| Contact – Section | Illustration | 600×1022 | **1200 × 2044** | about-us/ContactSection.tsx:339 |
| Contact – Section | Office icons (route / location) | 40×40 | **80 × 80** | :362/:363 |
| Contact – Section | Contact icon / social icon | 18 / 16 | **36 × 36 / 32 × 32** | :381/:409 |
| Contact – Section | Bottom banner photo | 1920×420 | **2560 × 560** | :479 |
| Policy pages | Section image | 816×459 | **1632 × 918** | site-pages/PolicyContent.tsx:26 |

## C. Blog CMS, countries, universities, events

| Editor | Field | Rendered box | Recommended | Source / notes |
|---|---|---:|---:|---|
| Blog article | Featured image | 1760×574 (listing featured) | **2560 × 835** | BlogsGrid.tsx:540; also header 960×411, cards 401×160, related 380×214 |
| Blog article | Author photo | 64×64 | **128 × 128** | ArticleHeader.tsx:70 |
| Blog taxonomy | Author photo | 144×144 | **288 × 288** | collections/blog/author/[slug]/page.tsx:37 |
| Blog blocks | Large image / Image | 850×478 | **1700 × 956** | ArticleBlocks.tsx:181/189 |
| Blog blocks | Image + text | 703×527 | **1406 × 1054** | :190 |
| Blog blocks | Infographic | 850 × natural | **1700 px wide** | :212 |
| Blog blocks | Gallery images | 343×343 | **686 × 686** | :209 |
| Blog blocks | Carousel images | 595×335 | **1190 × 670** | :210 |
| Rich text | Inline image | 850 × natural | **1700 px wide** | RichText.tsx:48 |
| Country page | Banner image | 1920×771 (min) | **2560 × 1028** | mbbs-russia/RussiaBanner.tsx:61 |
| Country page | Photo | ≈1153×1001 | **2048 × 1778** | CountryIntro.tsx:50; capped (gallery 2048) |
| Country page | Map image | 600 × natural | **1200 px wide** | WhyRussia.tsx:73 |
| Country page – Documents | Top / Middle / Bottom photo | 383×184 / 536×248 / 354×266 (desktop) | **766 × 368** / **1072 × 496** / **708 × 532** | mbbs-russia/stepsSSMU.tsx |
| Country page – Admission | Photo | 806×497 | **1612 × 994** | mbbs-russia/stepSection.tsx |
| Country page – About | Banner image | 1920×972 (90vh, min) | **2560 × 1296** | ui/PageBanner.tsx:44 |
| Countries card editor | Card image (country) | 1920×972 (country page banner) | **1600 × 810** | ui/PageBanner.tsx:44; card limit 1600; carousel card 471×135 |
| Countries card editor / University | Logo | 48×48 | **96 × 96** | countries/collegeCards.tsx:229 (cropped to a square) |
| University (builder + country list) | Featured image | 1920×771 (hero fallback) | **1600 × 643** | RussiaBanner.tsx:61; card limit 1600; cards ≈471×192 |
| University – Hero | Hero background | 1920×771 (min) | **2560 × 1028** | RussiaBanner.tsx:61 |
| University – Testimonials | Student photo | 446×334 | **892 × 668** | studentTestimonials.tsx:181 |
| University – Hostel | Facility photo | 1080×675 | **2048 × 1280** | hostelFacilities.tsx:201 |
| University – Accreditation | Logo | 44×44 | **88 × 88** | accreditation.tsx:118 |
| University – Faculty | Photo | 40×40 | **80 × 80** | faculty.tsx:87 |
| University – Gallery | Gallery image | 472×224 | **944 × 448** | univLayoutPreview.tsx:220 |
| University – FMGE / Benefits | Video thumbnail | 975×548 | **1920 × 1080** | fmgeClasses.tsx:132, benefits.tsx:179; `video-thumbnail` profile stores up to 1280 px |
| Event – Overview | Image | 703×527 | **1406 × 1054** | events/EventDetails.tsx:111 |
| Event – Speakers | Photo | 64×64 | **128 × 128** | :128 |
| Event – Gallery | Image | 363×272 | **726 × 544** | :153 |

## D. Unresolved — no exact size shown (the picker says "not confirmed for this field yet")

| Field | Why no exact size |
|---|---|
| Enroll Now background pattern; Contact bottom-banner pattern | Height follows the section's text; no fixed height in code |
| Navbar About/Collections/Gallery dropdown images; Countries mega-menu image | Width fixed (160 / 185) but height stretches with the number of links |
| Exclusive universities – card background | Field is never displayed on the public page |
| Event gallery grid (site page) | Component is not used on any public route |
| Blog Social image; Event social share image | Open Graph only (not on the page); code sets no size. 1200 × 630 is the usual platform convention — confirm before adopting |
| Blog page banner; blog-hero block | Height follows the title and text |
| Blog image grid block; Event image grid; Gallery photo grid / masonry / mosaic / carousel / cover / single image | Size depends on columns, shape and layout chosen per block by the editor |
| University section images: Introduction (overview), Event image (section + items), Documents photo, Admission background, Mess photo, Training card photo | Height follows neighbouring text, or depends on the bundled default image |
| Event featured image | Hero height follows the text (cards show it at 468×263) |
| Gallery album-header background | Header height not fixed |
| Post builder "Image" section (`sectionOptions.ts`) | Not rendered on any public page |

Gallery replace dialog (`GalleryReplaceImage`) shows the chosen image's real size, without a recommendation.

## Observations for the frontend owner (not changed)

- Thumbnail-usage fields (Freshers video thumbnail, Videos page thumbnails, university video thumbnails) are drawn up
  to 808–1720 CSS px wide. Since the `video-thumbnail` profile (1280 px) they are no longer capped at 640 px; the
  shared `thumbnail` profile stays at 640 px for other fields (e.g. the Blog author photo). Responsive delivery is still
  future work: the page serves one stored file at every width.

## Video thumbnails (`video-thumbnail` profile, 1280 px)

- **Scope:** only five fields declare `usage: "video-thumbnail"`: Gallery › Videos featured thumbnail and grid thumbnail
  (`lib/cms/site-pages/fields/video-grid.ts`), Homepage › Freshers Party thumbnail (`lib/cms/homepage/fields/freshers-party-highlights.ts`),
  and the FMGE Classes and Benefits video posters (`components/cms/records/UniversitySectionSettings.tsx`). Any other image
  field keeps its previous profile.
- **Why a dedicated profile:** the shared `thumbnail` profile (640 px) also serves the Blog author photo. Video posters
  are shown much wider than 640 px on desktop and retina screens, so they need a larger cap without changing that field.
- **Why 1280 px and not 1920 px:** measured on a photographic 16:7 crop (`scratchpad` C3 visual comparison): the 640 px file
  is visibly soft from about 1024 CSS px, and 1280 px holds near the 1920 px reference at every width tested. A 1280 px
  WebP was about 106 KB against 31 KB at 640 px and 212 KB at 1920 px. A single 1920 px file would add roughly 180 KB to every
  mobile page load for a 335 px-wide box, so it is not the default. These are measurements on one image, not a general rule.
- **Recommendations vs stored size:** the recommended sizes are for high-density screens (×2 of the rendered box). Where a
  recommendation is larger than 1280 px, the field is marked with `storedMax`; the hint says what is stored and compares
  the current image with that stored size, not with the full recommendation.
- **Existing files are not reprocessed.** Images uploaded before this change keep their 640 px copy until they are
  uploaded again. The optimiser never enlarges an image, so re-uploading a 640 px file does not help.
- `BlogCard.tsx:58` `sm:h-[170]` and `LatestBlogs.tsx` `min-h-[60]` have no unit (invalid CSS); `ExpertCounsellingSection.tsx:139`
  `max-w-155lg:max-w-none` is missing a space.
