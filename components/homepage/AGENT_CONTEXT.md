# Directory: components/homepage
Primary Purpose: Every section rendered on the single-page marketing homepage (`app/page.tsx`), plus a few sections reused by `components/about-us/page.tsx` and `components/partner-with-us/`. The folder is dominated by self-contained "section" components: each one owns its own data arrays (copy, image paths, YouTube IDs), its own scroll-reveal animation (an `IntersectionObserver` that flips a `visible` boolean), a scoped `<style>` block with keyframes injected into the page, and Figma-derived `clamp(min, Nvw, max)` sizing. Only three files export reusable pieces (Button-like CTAs come from `@/components/ui/Button`): `univCard.tsx`, `ExpertCounsellingSection.tsx` (prop-driven `type`), and `GloballyRecognizedUniversities.tsx` (exports `Peck` + `UnivCardProps`). All sections except `univCard.tsx` declare `"use client"`. No file here fetches data, calls an API route, or performs auth.

## Files

### `AboutSection.tsx`
[AboutSection.tsx]: Homepage "About Study Palace Hub" split card — gradient headline, body copy, three feature rows, "Read more" CTA and a full-height graduation photo with two floating "Elite Colleges" badges.
- **Runtime:** client (`"use client"`); hooks `useRef`, `useState`, `useEffect`; no timers, no window listeners.
- **Purpose:** Company-overview section on the homepage, rendered at `app/page.tsx:43` between `TestimonialsSection` and `PersonalisedServices`.
- **Props:** none. `export default function AboutSection()`.
- **State & effects:** `visible` (boolean, `false`) and `sectionRef: RefObject<HTMLDivElement|null>`. One `IntersectionObserver` with `{ threshold: 0, rootMargin: "0px 0px -60px 0px" }` sets `visible=true` once and immediately `disconnect()`s; effect cleanup disconnects again. No state for hover — every hover effect is pure CSS (`.about-read-btn:hover`).
- **Handlers:** none at all. The "Read more" `Button` (`variant="brand" size="bare" shape="pill"`) has no `href`, no `onClick` and no `Link` wrapper, so it is a dead CTA.
- **Constants & types:** local `features` array of 3 identical cards (`title: "Top ranked partner Universities"`, `description: "Lorem Ipsum Dolor Sit Amet Consectetur."`) with `iconSrc` `/home/about-check-blue.svg`, `/home/about-check-green.svg`, `/home/about-check-orange.svg` and `iconBg` `#e4e8f3`, `#dff2e3`, `#f2e9e0`. `interface FeatureCardProps { title; description; iconSrc; iconBg; visible: boolean; delay: string }`. Local subcomponent `FeatureCard` renders a fixed `height: 80` row and derives `opacity/translateX` from `visible` with `transition: opacity .6s ease ${delay}, transform .6s cubic-bezier(0.22,1,0.36,1) ${delay}`; delay passed as `` `${0.38 + i * 0.1}s` ``. Injected `<style>` defines `aboutFadeUp`, `aboutSlideRight`, staggered class delays (`.about-badge` .05s, `.about-title` .18s, `.about-body` .3s, `.about-btn` .72s, `.about-image` .2s) and the `.about-read-btn` hover/active/arrow rules.
- **Data flow:** `visible` → CSS class suffix (`visible`) on `.about-badge/.about-title/.about-body/.about-btn/.about-image` plus inline styles for the two floating badges (top badge translateY(-16px) scale(.95), bottom (16px)) → keyframe/transition animations. Data is static module constants; no fetching.
- **Dependencies:** `next/image`, `react`, `@/components/ui/Button` (named `Button`).
- **Consumers:** `app/page.tsx`.
- **Notes:** Section shell `bg #e8f2f4`, inner card `maxWidth: 88.54vw`, `minHeight: clamp(500px, 42.66vw, 819px)`, shadow `0px 16px 40px -8px rgba(88,92,95,0.16)`. Images: `/home/about-book-icon.svg` (badge), `/home/about-check-blue.svg` (reused by both floating badges), `/home/about-graduation.jpg` (`fill`, lazy, `sizes="(max-width:640px) 88.54vw, (max-width:1024px) 50vw, 55vw"`, real alt text); the white card stacks its fixed-width copy column above the image below 640px to prevent the image column collapsing to 45px on narrow phones.. The two floating cards are copy-pasted markup with the same hard-coded "Elite Colleges" / "Lorem Ipsum D..." text. Sizing mixes raw px (`height 80`, `width 188`), `vw` gaps and `clamp()`; left column width `clamp(300px, 34.27vw, 658px)` and the image column re-declares `minHeight` independently. `aria-hidden` on the arrow span; decorative icons use empty `alt`.

### `AmbassadorSection.tsx`
[AmbassadorSection.tsx]: "Big Moment — Indian Ambassador at SamSMU" copy block beside a YouTube embed that starts muted-autoplay only after the section scrolls into view.
- **Runtime:** client; hooks `useState`, `useRef`, `useEffect`; no timers or listeners.
- **Purpose:** News/credibility section on the homepage (`app/page.tsx:41`), right after `BigNewsSection`.
- **Props:** none.
- **State & effects:** `autoplay` (boolean, `false`) and `sectionRef`. `IntersectionObserver` with `{ threshold: 0.3 }` sets `autoplay=true` once, then `disconnect()`; cleanup disconnects.
- **Handlers:** none; playback is controlled purely by the iframe `src` string.
- **Constants & types:** inline `src` = `https://www.youtube.com/embed/65sJUo-Blqg?rel=0&modestbranding=1`, with `&autoplay=1&mute=1` appended when `autoplay` is true. Video box `w-[42.24vw] h-[23.96vw]`, `rounded-[1.67vw]`, hard offset shadow `21px 21px 0px 0px rgba(2,135,59,1)`. Colors `#0d1b2e`, `#1a56db`, `#15803d`, gray body copy. Drop-cap styling: first "S" at `1.56vw` in `'Inter'`.
- **Data flow:** `autoplay` → different iframe URL. All text is hard-coded JSX (no data array, no CMS).
- **Dependencies:** `react` only (no `next/image`, no `next/link`).
- **Consumers:** `app/page.tsx`.
- **Notes:** Changing the iframe `src` remounts the player, so the video reloads instead of seamlessly autoplaying (and loses any user position). `title="Big Moment: Indian Ambassador at SamSMU"` is set; `allowFullScreen` + broad `allow` list; no `loading="lazy"`. Layout is 100 % `vw`-based with no `md:`/`lg:` breakpoints, so text scales down to unreadable sizes on phones and the fixed `2.5vw` headings do not reflow.

### `BigNewsSection.tsx`
[BigNewsSection.tsx]: CMS-driven Big News carousel with full-image photos, a gradient copy column, and a content-sized white quote card. Desktop retains the 49.375% photo split; below a 1280px container width, panels stack. Story, card and footer stay in normal flow, wrap long words and expand the shared grid row to fit the tallest slide. Body/card copy has a 16px minimum. Photos use optimized next/image fill + contain and responsive sizes, without zoom cropping; blank images still show the gradient.
- **Props:** optional heading, cardLabel and BigNewsSlide[]; DEFAULT_CONTENT and exported types retain their CMS contract. Used by ClassicHomePage and HomePageRenderer (public + admin preview).
- **Interactions:** 5-second autoplay, 700ms horizontal transitions, wrapping, inert inactive slides, touch tap to pause, horizontal swipe below 1280px. ResizeObserver measures the section for swipe eligibility in narrow editor canvases. Keyboard-focus pause/resume button; no arrow controls. Reduced motion and hidden tabs stop autoplay; reduced motion also disables reveal/card animations.
- **Layout safety:** carousel overflow remains hidden to mask inactive panels; decorative quote marks intentionally clip inside the card. Text is neither clamped nor absolutely positioned. The card no longer overlays the photo. Source verification and evidence: work/big-news-responsive/REPORT.md.

### `EnrollNowSection.tsx`
[EnrollNowSection.tsx]: Navy "Enroll Now!.. to study MBBS in Abroad Next Year 2026‑27!.." CTA band with a faded skyline pattern, a white `/contact-us` link styled as a button, and a full-width classroom photo.
- **Runtime:** client; hooks `useRef`, `useState` ×2, `useEffect`.
- **Purpose:** Closing enrollment CTA on the homepage (`app/page.tsx:52`), just before `MBBSCountries`.
- **Props:** none.
- **State & effects:** `visible` (reveal), `sectionRef` (untyped `useRef(null)`) (the unused `btnHovered` state was removed 2026-11-14). One `IntersectionObserver` (`threshold: 0, rootMargin: "0px 0px -60px 0px"`) sets `visible` once and disconnects; cleanup disconnects.
- **Handlers:** none in JS — the CTA is a `next/link` `<Link href="/contact-us" aria-label="Enroll now">`. Hover/active/arrow movement is CSS (`.enroll-btn-inner:hover`, `.enroll-btn-inner:active`, `.enroll-arrow`).
- **Constants & types:** subtitle "Study Palace Hub" (`#bacbff`, `letterSpacing: 3.41px`), heading uses `&#x2011;` non-breaking hyphen in "2026‑27", button text `#022e78` on `bg-white`, height `clamp(42px, 3.33vw, 64px)`. Section `backgroundColor: "#022e78"`, `aria-label="Enroll Now Section"`. Injected keyframes: `enrollFadeUp`, `enrollFadeIn`, `enrollSlideUp`, `arrowSlide` and staged classes `.enroll-subtitle` (.1s) / `.enroll-title` (.25s) / `.enroll-btn` (.42s) / `.enroll-image` (.55s).
- **Data flow:** `visible` → `visible` class → staged keyframe reveals; static content otherwise.
- **Dependencies:** `next/image`, `next/link`, `react` (no `Button` component here).
- **Consumers:** `app/page.tsx`.
- **Notes:** Images `/home/enroll-bg-pattern.png` (`fill`, `opacity: 0.05`, `objectPosition: "center top"`) and `/contact-us/chairs.jpg` (`fill`, `object-cover object-center p-7` — padding on a `fill` image shrinks the painted box rather than insetting it). Background wrapper is `aria-hidden`. Arrow is drawn flipped with `transform: scaleY(-1)`, matching the Figma export. `btnHovered` is leftover cruft that will trip `no-unused-vars` style linting.

### `ExpertCounsellingSection.tsx`
[ExpertCounsellingSection.tsx]: Counselling CTA that switches its left visual between an aeroplane illustration (`type="flight"`) and a static India location map (`type="location"`), with a floating graduation-cap graphic and the shared `FormCard` lead form on the right.
- **Runtime:** client; hooks `useRef`, `useState` ×2, `useEffect` ×2; one `setTimeout` for the cap animation.
- **Purpose:** Lead-generation band. Homepage renders `type="flight"` (`app/page.tsx:50`); the About Us page renders `type="location"` (`components/about-us/page.tsx:89`).
- **Props:** `{ type }: ExpertCounsellingSectionProps`, where `export type ExpertCounsellingSectionProps = { type: "flight" | "location" }`. Required, no default; no other props.
- **State & effects:** `visible` (reveal), `showCap` (delays the cap drop-in), `sectionRef`. Effect 1: `IntersectionObserver` with `{ threshold: 0.15 }` sets `visible=true` but **does not disconnect** (keeps firing `setVisible(true)` on later entries — harmless re-renders); cleanup disconnects. Effect 2: runs when `visible` changes — if visible, `setTimeout(() => setShowCap(true), 900)`, cleaned up with `clearTimeout`.
- **Handlers:** none. No `onSubmit` here — the form's submit is handled inside `components/ui/form.tsx` (`onSubmit={(e) => e.preventDefault()}`, no network call).
- **Constants & types:** copy "Admissions Open 2026-27" and "Get Expert Counselling for MBBS admission!"; images `/home/flight.svg` (`width 780 height 600`, `priority`, hover `scale-102`), `/home/cap.svg` (`width/height 165`, `rotate(-5.28deg)`, `priority`). Section gradient `from-[#0e2c47] via-[#0f2858] to-[#143274]`, glow orbs `#00923F` (top-right) and `#3163FF` (bottom-right). Injected keyframes `slideInLeft`, `slideInBottom`, `slideInRight`, `dropInRight (-5.28deg)` with classes `.anim-flight`, `.anim-form`, `.anim-title`, `.anim-cap`.
- **Data flow:** `type` → left column branch (`LocationMap` vs plane block); `visible` → `.anim-*` classes and `FormCard`'s own `visible` prop; `showCap` → `.anim-cap.visible`.
- **Dependencies:** `next/image`, `react`, `../about-us/LocationMap` (default, no props), `../ui/form` imported twice as `Form` **and** `FormCard` (both resolve to the same default export; `Form` is never used — dead import). `FormCard` is `{ visible: boolean }`.
- **Consumers:** `app/page.tsx`, `components/about-us/page.tsx`.
- **Notes:** The heading/plane block is only rendered for `type="flight"`, so on About Us the right side is just the form beside the map (layout still reserves `lg:w-[46%]`). Tailwind v4 spacing shorthand (`w-125`, `h-150`, `max-w-145`, `bg-linear-to-b`) and a typo `max-w-155lg:max-w-none` (missing space, so both classes collapse into one invalid token). Form inputs are uncontrolled and unvalidated; nothing is persisted or posted.

### `FreshersPartyHighlights.tsx`
[FreshersPartyHighlights.tsx]: "Fresher's Party Highlights" — two counter-scrolling photo marquees (16 event photos) plus two YouTube thumbnail cards that swap to an autoplay iframe on click.
- **Runtime:** client; hooks `useRef`, `useState`, `useEffect`, plus `CSSProperties` type import. `VideoCard` has its own `playing` state.
- **Purpose:** Social-proof/gallery section on the homepage (`app/page.tsx:51`).
- **Props:** default export takes none. Subcomponents take props declared here: `MarqueeRowProps { images: string[]; direction?: "left" | "right" (default "left"); speed?: number (default 38) }`; `VideoCardProps { video: PartyVideo; visible: boolean; index: number }`.
- **State & effects:** section `visible` (boolean) + `sectionRef: RefObject<HTMLElement|null>`; `IntersectionObserver` (`threshold: 0, rootMargin: "0px 0px -60px 0px"`) sets `visible` once and disconnects. `VideoCard.playing` starts `false`; iframe `src` is only mounted after click. No timers/intervals — marquee motion is CSS (`fphLeft`/`fphRight`, `animation-play-state: paused` on hover).
- **Handlers:** `VideoCard` play button `onClick={() => setPlaying(true)}` (`aria-label="Play video"`, YouTube-style SVG badge). No other handlers.
- **Constants & types:** `ROW_1` = `/home/partyone.webp` … `/home/partyEight.webp` (8 files, note mixed casing `partyThree`–`partyEight`); `ROW_2` = `/home/partyNine.webp` … `/home/partySixteen.webp` (8 files). `VIDEOS: PartyVideo[]` = `{id:"f7kfU3T5yA0", thumb:"/home/party-video1.jpg", title:"Impulse NCSA", channel:"Study Palace Hub"}` and `{id:"dp7__dZmSU8", thumb:"/home/party-video2.jpg", title:"Fresher's Party Highlights", channel:"Rhythm 3.0 Samara"}`. Eyebrow text `NCSA & SAMSu` (typo for SamSMU), heading gradient `linear-gradient(135deg,#00923F,#3163FF)`. Marquee rows: height `clamp(120px,14.58vw,280px)`, tile width `clamp(150px,17.71vw,340px)`, speed 38s/42s, three copies of the image list with `translateX(-33.333%)`. Video card: `clamp(280px,42.08vw,808px)` × `clamp(161px,24.22vw,465px)`. Channel avatar `/home/party-channel-thumb.jpg`, "Watch on" wordmark `/home/party-yt-wordmark.svg`.
- **Data flow:** `images` → `[...images, ...images, ...images]` for a seamless loop; `index` → per-card transition delay `0.1 + index*0.15`s; `playing` → `<img thumb>` vs `<iframe src="https://www.youtube.com/embed/<id>?autoplay=1&rel=0&modestbranding=1">`.
- **Dependencies:** `next/image`, `react`, `@/components/ui/Button`.
- **Consumers:** `app/page.tsx`.
- **Notes:** `MarqueeRow` and `VideoCard` are local (not exported); only the prop interfaces are exported. The "Watch on YouTube" pill is decorative (no link). `iframe title` uses `video.title`; no `sandbox`. Alt text for tiles is generated (`Party highlight N`), circular alt `Study Palace Hub`. "NCSA & SAMSu" should be "SamSMU". Section background `#e8f2f4`, `overflow: hidden`, gap `clamp(24px,2.5vw,48px)`.

### `GloballyRecognizedUniversities.tsx`
[GloballyRecognizedUniversities.tsx]: "Globally Recognized Universities" header + WHO/NMC line, campus photo, and a 3×2 grid of `UnivCard` tiles; also exports the `Peck` folded-corner SVG and the `UnivCardProps` type consumed by `univCard.tsx`. Names of published universities refresh from `/api/content/universities`; unpublished ones keep their card with the CMS name (only universities of inactive countries are hidden); local logo/layout assets remain code-owned, with bundled names as the network-failure fallback.
- **Runtime:** client; hooks in the main component (`useRef`, `useState`, `useEffect`) and in `Peck` (`useRef`, `useState`, `useEffect` with `ResizeObserver`).
- **Purpose:** University showcase on the homepage (`app/page.tsx:45`). It is **not** imported by `app/(site)/countries/mbbs-in-russia/page.tsx` (the older dependency listing was stale).
- **Props:** none on the default export. `Peck` props: `{ color: string; show: boolean; width: string; height: string }`.
- **State & effects:** `visible` (one-shot reveal) + `sectionRef: RefObject<HTMLElement|null>`; `IntersectionObserver` `{ threshold: 0, rootMargin: "0px 0px -60px 0px" }` → `visible=true`, disconnect, cleanup. `Peck`: `box: {w,h} | null`, measured with `ResizeObserver` on its own div (`setBox({w: e.contentRect.width, h: e.contentRect.height})`), disconnected on cleanup; SVG renders only once `box` exists.
- **Handlers:** none here (hover state lives in `UnivCard`).
- **Constants & types:** `universities` (6): Samara State Medical University `/home/partner/logo-samara.png` (157), Novosibirsk State University `logo-novosibirsk.png` (157), Kabardino-Balkarian State University `logo-kbsu.png` (117), Ural State Medical University `logo-ural.png` (133), East European University `logo-eeu.png` (161), International Black Sea University `logo-ibsu.png` (163); each with `cardBg`/`labelBg` Tailwind arbitrary classes such as `bg-[#cbd5e1]` / `bg-[#1d6eb7]`. `export interface UnivCardProps { univ: (typeof universities)[number]; visible: boolean; index: number }`. Geometry helpers: `PECK_GAP = 5`, `PECK_RADII = [9, 5, 9]`, `type Pt = [number, number]`, `unit(from, to)`, `roundedPolygon(pts, radii)` → SVG `d` string with quadratic corners, `peckPath(w, h)`. `cardGap = "gap-[clamp(10px,1.25vw,26px)]"`. Rows are `slice(0,3)` and `slice(3,6)`.
- **Data flow:** `visible` → `translate-y-*`/`opacity` transition classes with `transitionDelay` 0.05s (title), 0.15s (paragraph), 0.25s (WHO line), 0.1s (collage); `visible` is also forwarded to each `UnivCard` as a reveal trigger and used as `index` (0–2 then 3–5) for stagger.
- **Dependencies:** `next/image`, `react`, `./univCard`.
- **Consumers:** `app/page.tsx`; `univCard.tsx` imports `Peck` and `UnivCardProps` back from this file (intentional circular import).
- **Notes:** Colors are stored as Tailwind class strings and later parsed with a regex in `univCard.tsx` — easy to break. Campus image `/home/univ-campus.jpg` inside `aspect-808/774`, `md:flex-[0_0_49.3%]`. Header gradient uses `bg-linear-173 from-brand-green from-13% to-brand-blue to-87%`. Copy references "Study MBBS Abroad" span colored `text-brand-royal`; `&#8209;` non-breaking hyphens used repeatedly. No link to country/university detail pages — cards are non-navigating.

### `HeroBanner.tsx`
[HeroBanner.tsx]: Full-viewport photo hero with two `<h1>` headlines ("Study In Abroad From" / "12+ Countries"), lorem-ipsum subtitle, and "Register Now" / "Explore Courses" CTAs.
- **Runtime:** client (`"use client"`) but effectively stateless — `useState` is imported and never used; no hooks actually run.
- **Purpose:** Top-of-page hero, first component in `app/page.tsx` (`app/page.tsx:33`). Note `app/page.tsx` overlays a separate `<SearchBar>` on top of it with `absolute ... top-123`.
- **Props:** none.
- **State & effects:** none. No observer, no timers, no listeners.
- **Handlers:** none. "Register Now" and "Explore Courses" have no `onClick`/`href` — both are inert.
- **Constants & types:** background `/home/hero-bg.jpg`, `backgroundSize: "cover"`, section `height: "100vh"`; inner wrapper `min-h-[92vh] bg-[#020916]/30`, `select-none`. Headline font stack `'Playfair Display', 'Frank Ruhl Libre', serif`; button gradients `linear-gradient(90deg,#00923F 0%,#00b4d8 50%,#3163FF 100%)`; second button uses the padding-box/border-box double-gradient trick on `#061833`.
- **Data flow:** static JSX only.
- **Dependencies:** `react` (unused `useState`), `lucide-react` (`ArrowRight`, used as `rightIcon`), `@/components/ui/Button`.
- **Consumers:** `app/page.tsx`.
- **Notes:** Two `<h1>` elements in one hero is an SEO/a11y problem; the subtitle is placeholder "Lorem ipsum…". `max-w-262.5`, `max-w-270`, `leading-tighter` are Tailwind v4 arbitrary-spacing scale classes (valid but unusual). `text-center` is applied to a `flex flex-col items-start` container (`mx-0 px-16`), so the text is left-aligned despite the class. Everything is hard-coded; no image `alt` needed because the photo is CSS background.

### `LatestBlogs.tsx`
[LatestBlogs.tsx]: "Our Latest Blogs" — a single-card horizontal carousel (slide track + dots) with category badge, title, description and a "Read Full Story" button.
- **Responsive (2026-11-24):** Touch swipe (touch/pen pointer drag ≥40px, mostly horizontal; `touch-pan-y` keeps vertical scroll; the click after a swipe is swallowed), ArrowLeft/Right on the carousel region, dots jump straight to their slide (24px-tall targets, same 10px dot spacing), inactive slides `inert` + `aria-hidden`, transition off under reduced motion.
- **Runtime:** client; hooks `useState` ×3, `useRef`, `useEffect`; `setTimeout` inside `navigate`.
- **Purpose:** Blog teaser carousel on the homepage (`app/page.tsx:47`, carries an inline `{/*PX TO VW VALUE CHANGE KRNI HAI*/}` TODO comment in the page).
- **Props:** none.
- **State & effects:** `current` (slide index), `animating` (transition guard), `visible` (header reveal), `sectionRef: RefObject<HTMLElement|null>`; `len = blogs.length`. `IntersectionObserver` (`threshold: 0, rootMargin: "0px 0px -60px 0px"`) sets `visible` and disconnects. `navigate(direction)` guards on `animating`, sets it `true`, then after `setTimeout(..., 560)` advances `current` with modulo wrap and resets the flag.
- **Handlers:** prev/next icon `Button`s (`aria-label="Previous blog"` / `"Next blog"`); dot `Button`s (`aria-label={`Go to slide ${i+1}`}`) call `navigate(i > current ? "next" : "prev")` only when `i !== current` — dots therefore step one slide at a time instead of jumping. "Read Full Story" has no handler/link.
- **Constants & types:** `blogs` array of 3 objects `{ id, category: "Field of Study", title: "Top Trending Courses for 2026: Get Ahead in Your Studies Abroad", description, image: "/home/blog-graduation.jpg" }` — all three entries are identical apart from `id`. Badge icon `/home/blog-book-icon.svg`. Background `#f4faf6`, ambient blobs, gradient title `bg-linear-to-r from-brand-green via-[#028a3e] to-[#1e50d8]`, active dot width `32` / `#00923F` vs inactive `10` / `#cbd5e1`.
- **Data flow:** `current` → track `style={{ transform: translateX(-${current*100}%) }}` with `transition-transform duration-700`; `isActive` → `priority` on the visible slide's `Image`; `visible` → `lb-heading`/`lb-sub` keyframes.
- **Dependencies:** `react`, `next/image`, `@/components/ui/Button`.
- **Consumers:** `app/page.tsx`.
- **Notes:** Duplicate demo content and the same image for every slide; no links to `/blog` or slugs. `setTimeout` not cleared on unmount. The `.lb-track` CSS class is defined in the injected `<style>` but the track actually uses Tailwind classes, so `.lb-track` is dead CSS. Images render with `fill` + `sizes="(max-width:768px) 100vw, 50vw"`.

### `Marquee.tsx`
[Marquee.tsx]: "Our Partner" heading plus an infinite, hover-pausable strip of partner-university logos with faded edges. Names and active visibility refresh from `/api/content/universities`; local logo associations and the bundled strip remain the network-failure fallback.
- **Runtime:** client directive present but **no hooks at all** — fully static render.
- **Purpose:** Partner-logo social proof directly under the hero (`app/page.tsx:37`, imported as `PartnersMarquee`).
- **Props:** none. `export default function PartnersMarquee()` (name differs from the filename).
- **State & effects:** none. Animation is CSS only (`partnersScroll 40s linear infinite`, `:hover { animation-play-state: paused }`).
- **Handlers:** none.
- **Constants & types:** `partners` — 19 `{ name, src }` entries under `/home/partner/`: `novosibirsk.svg`, `samarastatemedical.svg`, `kabardinobalkarian.svg`, `easteuropian.svg`, `gruni.svg`, `ncsa.svg`, `logo-ibsu.png` (only PNG in the set), `ural.svg`, `grigol.svg`, `europeanuniveristy.svg`, `amur.svg`, `bau.svg`, `dtmu.svg`, `jalalabadinternational.svg`, `jalalabadstate.svg`, `kazanfederal.svg`, `kazanstate.svg`, `oshinternational.svg`, `oshstate.svg`. `track = [...partners, ...partners]` for the seamless `translateX(-50%)` loop. Section `#e8f2f4`, card `222×100` @1920 → `clamp(120px,11.56vw,222px)` × `clamp(54px,5.21vw,100px)`, `bg #f2f5ff`, `border 1px solid #bacbff`, `radius clamp(6px,0.63vw,12px)`; gradient title `linear-gradient(160deg,#00923F 12.7%,#3163FF 87.2%)`; subtitle "A Trusted Network Spanning the Entire Country".
- **Data flow:** static array → duplicated track → CSS keyframe scroll. No data fetching.
- **Dependencies:** `next/image` only.
- **Consumers:** `app/page.tsx` (as `PartnersMarquee`).
- **Notes:** List keys are array indices (`key={i}`) — acceptable because the track is static. Logos are `next/image` (`width 180 height 80`, `object-contain`, `draggable={false}`, `maxWidth: 82%`) with the university name as `alt`. Heading carries `pt-19` (76px top padding) inside an already padded section. Left/right fade overlays are `aria-hidden` divs. Some file names are misspelled (`easteuropian.svg`, `europeanuniveristy.svg`) — do not rename without updating this array.

### `MBBSAbroad.tsx`
[MBBSAbroad.tsx]: "Study MBBS Abroad" header, two pill tabs (MBBS Abroad / Study Abroad) and country photo cards with an "Apply Now" glass overlay. Active country names/flags refresh from `/api/content/countries`; source imagery and original cards remain the network-failure fallback.
- **Responsive (2026-11-24):** Below a 340px container the card's inner side padding is 4px (was 10px) so the Apply Now pill no longer clips its arrow at 320px. Card title `wrap-anywhere`: a long unbroken CMS country name used to widen the absolutely-positioned title box past the card.
- **Runtime:** client; hooks `useState`, `useRef`, `useEffect`; `CountryCard` adds `imgError`/`flagError`.
- **Purpose:** Country-options grid on the homepage (`app/page.tsx:48`, also flagged with a `PX TO VW` TODO comment).
- **Props:** none on the default export. Local `CountryCardProps = { country: { id: number; name: string; flag: string; image: string; flagImg: string | null }, visible: boolean, index: number }` — `visible`/`index` are passed but **not destructured or used**.
- **State & effects:** `visible` (reveal), `activeTab` (0-based, default `0`), `sectionRef`. `IntersectionObserver` (`threshold: 0, rootMargin: "0px 0px -60px 0px"`) sets `visible` once and disconnects. `CountryCard`: `imgError` and `flagError` booleans driven by image `onError`.
- **Handlers:** tab `Button` `onClick={() => setActiveTab(i)}` (only restyles the tab); `img onError` → `setImgError(true)` → falls back to an Unsplash URL; flag `onError` → `setFlagError(true)` → falls back to the emoji. "Apply Now" `Button` has no handler/link.
- **Constants & types:** `countries` (5) = Russia 🇷🇺 (`/home/mbbs-abroad-russia.jpg`, `flagImg: "/home/mbbs-abroad-flag-russia.png"`), Georgia 🇬🇪, Uzbekistan 🇺🇿, Kyrgyzstan 🇰🇬, Kazakhstan 🇰🇿 (all `flagImg: null`, images `/home/mbbs-abroad-<slug>.jpg`). `TABS = ["MBBS Abroad", "Study Abroad"]`. `GENERIC_CARD_IMAGE` — one generic medical Unsplash photo used for every card without a usable image (2026-11-14: replaced the position-based per-country photos, four of which were 404 and could show another country's photo). Tab styling: active = gradient `linear-gradient(136deg,#00923F 12.7%,#3163FF 87.2%)` white text; inactive = `1.333px solid #00923f` border with gradient text via `background-clip`.
- **Data flow:** `activeTab` only affects tab chrome — **the same 5 cards render for both tabs** (no filtering/state tied to the tab). `visible` gates `.ma-title/.ma-sub/.ma-tabs` keyframes (`maFadeUp`). Card fallbacks are per-card local state.
- **Dependencies:** `react` (default `React` import is unused), `lucide-react` (`ArrowRight`), `@/components/ui/Button`.
- **Consumers:** `app/page.tsx`.
- **Notes:** All photos use raw `<img>` instead of `next/image` (no optimization/lazy loading), justified only by the manual fallback logic. Class `sm:75` is invalid Tailwind (probably meant `sm:w-75`), so the card is just `w-full` on ≥sm. The bottom "glassmorphism" panel is inert: `bg-white/0 backdrop-blur-none border-white/0` and its `group-hover:bg-white/0` also resolves to nothing. Uses `h-auto!`/`rounded-full!` important modifiers. The `img` fallback swaps the `src` after hydration (hydration-safe, but causes a network retry).

### `MBBSAbroadHero.tsx`
[MBBSAbroadHero.tsx]: Navy skyline band with "Top Countries for Study in Abroad" copy, "Register Now" CTA, and five photo country cards (Russia, Georgia, Uzbekistan, Kazakhstan, Nepal) that lift on hover.
- **Responsive (2026-11-24):** Below 1280px (media + container query) `.mbbs-band` reaches behind the top of the card row and `.mbbs-band-fade` is a short fixed fade — the 340px minimum band used to leave the description in the white fade (unreadable). ≥1280px unchanged.
- **Runtime:** client; hooks `useState`, `useEffect`, `useRef`.
- **Purpose:** Destinations showcase on the homepage (`app/page.tsx:39`) directly after `OurStrength`.
- **Props:** none.
- **State & effects:** `mounted` (entrance trigger), `hoveredCard: number | null`, `sectionRef`. `IntersectionObserver` (`threshold: 0, rootMargin: "0px 0px -60px 0px"`) sets `mounted` and disconnects.
- **Handlers:** card `onMouseEnter={() => setHoveredCard(idx)}` / `onMouseLeave={() => setHoveredCard(null)}` — drives lift (`translateY(-10px) scale(1.025)`), stronger shadow, photo `scale(1.06)` and a blue bottom tint. No clicks or links.
- **Constants & types:** `countries` (5) → `/home/mbbs-russia.webp`, `/home/mbbs-georgia.webp`, `/home/mbbs-uzbekistan.webp`, `/home/mbbs-kazakhstan.webp`, `/home/mbbs-nepal.webp`. Background image `/home/mbbs-bg-pattern.jpg` (10 % opacity) over `#022e78`, band height `clamp(340px,32.19vw,618px)`, section `paddingBottom: clamp(200px,21vw,400px)`. Card `clamp(140px,17.6vw,338px)` × `clamp(155px,18.96vw,364px)`, photo area `76.1%`, label `23.9%` on `#f5f5f5`. Injected keyframes `mbbsFadeUp`, `mbbsCardUp`, plus CSS-only `.mbbs-card-divider`, `.mbbs-card-label`, `.mbbs-register-btn`.
- **Data flow:** `mounted` → staggered entrance via `opacity` + `transitionDelay: 0.55 + idx*0.08`s; `hoveredCard` → inline transform/shadow/photo scale. Copy is hard-coded ("MCI-approved", "Free counseling available!").
- **Dependencies:** `react`, `next/image`, `@/components/ui/Button`.
- **Consumers:** `app/page.tsx`.
- **Notes:** Two competing hover mechanisms — inline `hoveredCard` styles *and* `.mbbs-card:hover` CSS rules — both animate the same properties. Because `transition`/`transitionDelay` are set on the card for the entrance animation, the hover transform also inherits that delay. "Register Now" has `aria-label` but no handler. Comment block still says "Section total height ~820px" although the code uses `clamp()`s. Description names Nepal but the Fee/NMC claims are not linked anywhere.

### `MBBSCountries.tsx`
[MBBSCountries.tsx]: Centered "MBBS From 12+ Countries" heading, subtitle, gradient "Register Now" pill, and a large world-map image on a pale blue panel.
- **Runtime:** client; hooks `useRef`, `useState`, `useEffect`.
- **Purpose:** Closing map band on the homepage (`app/page.tsx:53`, last section).
- **Props:** none.
- **State & effects:** `visible` + `sectionRef` (untyped `useRef(null)`). `IntersectionObserver` (`threshold: 0, rootMargin: "0px 0px -40px 0px"`) sets `visible` once and disconnects; cleanup disconnects.
- **Handlers:** none. The "Register Now" `Button` is styled but has no `onClick`/`href`.
- **Constants & types:** `PINS` — 5 untyped objects (Russia, Italy, Nepal, Australia, Georgia) with `pinLeft`, `pinTop`, `labelLeft`, `labelTop` percentage strings, `rotate` (0 or `-12.67`) and `flip` booleans, plus the original Figma px comments. **`PINS` is never rendered** — no map pins exist in the JSX. Section `background: "#e6f0fb"`, `paddingBottom: "20px"`; heading `'Playfair Display'` `#022e78`; subtitle Helvetica `rgba(2,46,120,0.61)`; button gradient `linear-gradient(147deg,#00923F 12.7%,#3163FF 87.2%)`, height `clamp(40px,2.92vw,56px)`. Injected keyframes `mcFadeUp`, `mcPinDrop` (pin keyframe now unused).
- **Data flow:** `visible` → `mc-title/mc-sub/mc-btn/mc-map` classes; map container uses the aspect-ratio hack `paddingBottom: "40.49%"` with `marginTop: clamp(-20px,-1.04vw,-20px)`.
- **Dependencies:** `react`, `next/image`, `@/components/ui/Button`.
- **Consumers:** `app/page.tsx`.
- **Notes:** Significant dead code: the `PINS` data, the `mcPinDrop` keyframes, an empty overlay div, an empty div with the typo class `insert-0` (should be `inset-0`), and a `mixBlendMode: "lighten"` layer that paints nothing. The map `Image` uses `fill` but the class sets `h-[50vh]`, which fights the `fill` sizing inside a `padding-bottom` box — expect cropping/stretching. Heading says 12+ countries while only 5 are listed (in the unused `PINS`).

### `MBBSHeroSection.tsx`
[MBBSHeroSection.tsx]: Standalone, heavily animated alternate MBBS-abroad hero — 1920×1009 px gradient stage with parallax globe, floating medical icon bubbles, plane fly-bys, country badges, animated stat counters and "counsellor online" widget.
- **Runtime:** client; main component uses `useState` ×3 (`mouseX`, `mouseY`, `scrollY`) and `useRef` (`heroRef`); subcomponent `AnimatedCounter` uses `useState`/`useRef` ×2/`useEffect`.
- **Purpose:** Alternative hero for the MBBS-abroad landing experience. It is **not currently rendered**: `app/page.tsx:32` keeps it commented out (`{/* <MBBSHeroSection/> */}`), and no other file imports it.
- **Props:** none on the default export. Subcomponent props: `AnimatedCounterProps { target: number; suffix?: string (""); duration?: number (2000) }`, `FloatingIconProps { children; className?: string (""); delay?: number (0) }`, `IconBubbleProps { icon: ComponentType<{size?;color?;strokeWidth?}>; bgColor; strokeColor; size?: number (52) }`, `CountryBadgeProps { code; name; delay }`, `StatCardProps { icon; iconColor; value: number; suffix?; label; delay }`, `InfoCardProps { icon; iconBg; label; value; animDelay: string; className?: string }`, `ParticleProps { style: CSSProperties }`.
- **State & effects:** one effect adds a `passive` window `scroll` listener (`setScrollY(window.scrollY)`) and a `mousemove` listener on `heroRef` that converts cursor position to `-0.5…0.5` (`setMouseX((e.clientX-rect.left)/rect.width - 0.5)`, same for Y); cleanup removes both. `AnimatedCounter`: `IntersectionObserver` (`threshold: 0.3`) + `started` ref guard starts a `requestAnimationFrame` loop using `performance.now()` and ease-out quartic `1 - Math.pow(1-progress, 4)`, writing `Math.floor(ease * target)`; deps `[target, duration]`; cleanup only disconnects the observer — **the rAF loop is not cancelled** on unmount.
- **Handlers:** primary CTA `onMouseEnter`/`onMouseLeave` mutate `e.currentTarget.style.boxShadow` directly (0 8px 32px → 0 16px 48px, rgba(0,146,63,.45→.65)); everything else is decorative. No CTA navigates: "Apply Now – Free Counselling", "Watch Success Stories" and the Chat button are inert.
- **Constants & types:** `<style>` block `@import`s Google Fonts (Poppins 300–900 + DM Serif Display) and defines `floatY`, `floatY2`, `particleDrift`, `fadeSlideUp`, `fadeSlideLeft`, `planeFly`, `pulseGlow`, `shimmer`, `waveScroll`, `badgePop`, `orbitDot`, `orbitDot2`, `ringPulse`, `scrollBounce`, `onlinePulse` + `.shimmer-text`. `particles` = `Array.from({length: 28})` with pseudo-random `left/top/size/background/duration/delay` built **inside render** (recomputed every render). Stats: `450+ Partner Universities`, `98% NMC Approved`, `10K+ Students Placed`, `3L+ Starting Fee/Yr`. Country badges: RU Russia, KZ Kazakhstan, CN China, PH Philippines, GE Georgia, UZ Uzbekistan. Info cards on globe: "Recognised by / NMC / WHO / MCI", "Fees Starting / ₹3 Lakh / Year", "Eligibility / NEET Qualified", "Duration / 5+1 Yr Program". Section: `width: "1920px"`, `height: "1009.33px"`, gradient `linear-gradient(130deg,#003d1a 0%,#00712f 18%,#00923F 35%,#1a4fa0 65%,#3163FF 100%)`, plus 3 radial overlays, 60 px grid overlay, 90 px animated wave SVG.
- **Data flow:** `scrollY` → section `transform: translateY(scrollY * 0.3)` (parallax); `mouseX/mouseY` → glow orb `translate(mouseX*20px, mouseY*15px)` and globe `translate(mouseX*-12px, mouseY*-8px)`; `AnimatedCounter` counts when ≥30 % visible; `AnimatedCounter`/`CountryBadge`/`StatCard`/`InfoCard` all stagger via inline `animationDelay`.
- **Dependencies:** `react`, `lucide-react` (GraduationCap, Stethoscope, ShieldCheck, ClipboardList, CalendarDays, Building2, Users, BadgeCheck, IndianRupee, PlayCircle, MessageCircle, ChevronDown, Globe, Plane, Pill, Dna, UserCheck), `@/components/ui/Button` (`variant="brand"`, `"glass"`, `"brandSolid"`).
- **Consumers:** none (dead-but-retained code; only referenced in a commented-out line of `app/page.tsx`).
- **Notes:** Fixed `1920px × 1009.33px` with `overflow-hidden` means the design is cropped on anything narrower than 1920 px and never reflows (all inner sizes are px: 76 px headline, 480 px globe, 520 px blur orb). Mounting it would also cause a full section re-render on every `mousemove`/`scroll` event (`setState` in listeners), and the `@import` inside a component `<style>` is a render-blocking CSS request. Chat/Apply CTAs are non-functional. `AnimatedCounter`'s rAF loop lacks `cancelAnimationFrame` cleanup.

### `MeetOurTeam.tsx`
[MeetOurTeam.tsx]: "People Behind Our Success" team grid — one featured 2×2 portrait, four side cards, then two rows of four, all with hover zoom, gradient scrim, accent bar and name/role.
- **Responsive (2026-11-24):** Non-featured role text floor 11px (was 9px).
- **Runtime:** client; main uses `useRef`, `useState`, `useEffect`; `MemberCard` has local `hovered` state.
- **Purpose:** Team section on the homepage (`app/page.tsx:49`) and on the About Us page (`components/about-us/page.tsx:83`).
- **Props:** none on the default export. `MemberCard` props: `{ member: CustomTeamMember; visible: boolean; index: number; featured?: boolean (false) }`.
- **State & effects:** `visible` + `sectionRef`; `IntersectionObserver` (`threshold: 0, rootMargin: "0px 0px -60px 0px"`) sets `visible` once, disconnects, cleanup. Per-card `hovered` toggled by mouse events.
- **Handlers:** `onMouseEnter`/`onMouseLeave` on each card → `setHovered` → `scale-[1.06]` on the photo, green tint opacity, and the accent bar growing from `w-0` to `w-[clamp(20px,2vw,36px)]`.
- **Constants & types:** `featured` = `{ name: "Dr. Ben Carter", role: "Director", photo: "/home/team-paul.jpg" }`; `featuredSide` (4) = Dr. Chloe Davis / Chief Counselor `team-chloe.jpg`, Dr. Ethan Ford / Vice Chancellor `team-ethan.jpg`, Dr. Kara Lee / Marketing Director `team-kara.jpg`, Dr. Leo Martin / IT Support `team-leo.jpg`; `bottomRows` = 2×4: Nadia Owen (Legal Counsel), Paul Quinn (Financial Aid Officer), Ruth Stone (Research Director), Sam Taylor (HR Manager), Uma Vance (Event Coordinator), Will Xu (Professor of Anatomy), Yara Zafar (Head Librarian), Amy Baker (Dean of Academics) — photos `/home/team-<first>.jpg`. `interface CustomTeamMember extends Partial<TeamMember> { name: string; role: string; photo: string }` (note `TeamMember` in `types/index.ts` declares `image`, not `photo`; only works because the base is `Partial`). Background gradient `from-[#e7f3ec] via-[#eef5f6] to-[#e9effb]`; accent `#3aafa9`.
- **Data flow:** `visible` → each card's `opacity/translate-y` with `transitionDelay: 0.05 + index*0.06`s (indices 0…12 assigned manually: featured 0, side 1–4, bottom 5–12); `hovered` → per-card visual state. All data is hard-coded; nothing comes from `types/index.ts` at runtime.
- **Dependencies:** `next/image`, `react`, `@/types` (`TeamMember`, type-only).
- **Consumers:** `app/page.tsx`, `components/about-us/page.tsx`.
- **Notes:** `team-paul.jpg` is used twice (Ben Carter and Paul Quinn). The photo hover transition uses `duration-600ms`/`duration-400ms`, which are **not** valid Tailwind utilities (should be `duration-[600ms]`), so those transitions fall back to default timing. The green hover layer carries a leftover `style={{ backgroundImage: ' url("")' }}` — a dead empty URL. Grid is `grid-cols-2 md:grid-cols-4`; featured card is `col-span-2 md:row-span-2`; no social/LinkedIn links exist despite the old description (the `linkedin` field on `TeamMember` is unused). `alt={member.name}` is correct and meaningful.

### `OurStrength.tsx`
[OurStrength.tsx]: "Our Strength in Numbers" — two rows of white stat tiles with gradient-stroked icons, count-up animation on scroll, decorative "ghost" tiles and edge fades.
- **Responsive (2026-11-24):** Stat label size floor 11px (`clamp(11px, 0.78vw, 13px)`; was 9px on phones/tablets).
- **Runtime:** client; hooks `useState`, `useRef`, `useEffect`; custom hook `useCountUp` (state + `requestAnimationFrame`).
- **Purpose:** Credibility stats on the homepage (`app/page.tsx:38`), right after the partner marquee.
- **Props:** none on the default export. Exported types: `StatItem { icon: LucideIcon; value: number; suffix: string; label: string }`, `StatCardProps { item; iconSize; numSize; labelSize; playing; cardSize?: string }`, `StatRowProps { items: StatItem[]; ghostsBefore: number; ghostsAfter: number; offsetLeft: string; playing: boolean }`.
- **State & effects:** `playing` (starts `false`), `played` ref (one-shot guard), `sectionRef`. `IntersectionObserver` (`threshold: 0, rootMargin: "0px 0px -50px 0px"`) sets `played.current = true`, `playing = true`, disconnects. `useCountUp(target, duration = 1800, start)`: resets to `0` when `start` is false; otherwise rAF loop with `easeOutExpo(t) = t === 1 ? 1 : 1 - Math.pow(2, -10*t)`, forced to exactly `target` at completion; deps `[start, target, duration]`; cleanup `cancelAnimationFrame`.
- **Handlers:** `StatCard.onMouseEnter`/`onMouseLeave` mutate `currentTarget.style.transform` (`translateY(-5px)`) and `boxShadow` (`12px 16px 22px rgba(0,0,0,.06)` ↔ `0 22px 44px rgba(0,146,63,.13)`). No clicks/links.
- **Constants & types:** `ROW_ONE` = 4000+ Students Placed, 50+ Partner Universities, 15+ Countries, 2000+ Successful Graduates; `ROW_TWO` = 45+ Branches Across India, 150+ Team Members in India, 50+ Universities Affiliated With, 2000+ Doctors We Have Helped (icons GraduationCap, Building2, Globe, Award / MapPin, Users, BookOpen, Stethoscope). Card size `clamp(120px,13.5vw,240px)`; icon `clamp(22px,2vw,34px)`; number `clamp(20px,2.2vw,40px)`; label `clamp(9px,0.78vw,13px)`. Row ghost composition: `StatRow` 1 = `ghostsBefore 2 / ghostsAfter 1`, offset `clamp(-160px,-9vw,-20px)`; row 2 = `1 / 2`, offset `clamp(-40px,-2vw,0px)`. Each card injects `<linearGradient id={`grad-${label.replace(/\s+/g,"")}`}>` (`#0f766e → #1d4ed8`) and references it via `stroke: url(#id)`.
- **Data flow:** `playing` → `useCountUp` per card; numbers render `count.toLocaleString() + suffix`. Ghost cards and gradient edge fades (`linear-gradient(to right,#e8f2f4,transparent)`) create the "peek in from the side" look.
- **Dependencies:** `react`, `lucide-react` (incl. `LucideIcon` type).
- **Consumers:** `app/page.tsx`.
- **Notes:** `StatCardProps.cardSize` is accepted but ignored (`const cardSize` is recomputed inside `StatCard`), so callers cannot resize cards. Gradient IDs are derived from labels — safe today, but two identical labels would collide into one SVG gradient. `GhostCard` uses `shrink-0` with fixed clamp sizes and no `aria-hidden`. Rows are `overflow-visible` inside a section with `overflow-hidden`, so the ghosts are clipped at the section edge. Background `#e8f2f4`, `py-19`.

### `PersonalisedServices.tsx`
[PersonalisedServices.tsx]: "Our Personalised Services" — a 3×3 grid of nine white service tiles with icon, title, hover border/glow/accent bar.
- **Runtime:** client; main uses `useRef`, `useState`, `useEffect`; `ServiceCard` has local `hovered` state.
- **Purpose:** Services overview on the homepage (`app/page.tsx:44`), between `AboutSection` and `GloballyRecognizedUniversities`.
- **Props:** none on the default export. `ServiceCard` is inline-typed: `{ title: string; icon: string; visible: boolean; index: number }`.
- **State & effects:** `visible` + `sectionRef: RefObject<HTMLElement|null>`; `IntersectionObserver` (`threshold: 0, rootMargin: "0px 0px -60px 0px"`) sets `visible` once and disconnects. Per-card `hovered` from mouse events.
- **Handlers:** `onMouseEnter`/`onMouseLeave` → `setHovered` → border `#e2ece6 → #00923F`, lifted shadow, `translateY(-4px)`, icon box tint, top-right radial glow and the 2.5 px bottom gradient bar (`#00923F → #34d399 → #3163FF`). `group-hover:` also scales the icon and recolors the title. No clicks/links.
- **Constants & types:** `services` (9, `{ id, title, icon }`): One-to-One Career Counselling (`/home/service-onetoone.png`), University Selection Assistance. (`service-university.png`), Admission Guidance. (`service-admission.png`), Visa & Documentation Support. (`service-visa.png`), Travel & Pre-Departure Assistance. (`service-travel.png`), Continuous Student Support (`service-student.png`), On-Arrival Benefits. (`service-arrival.png`), Indian Food & Lifestyle Support. (`service-food.png`), Accommodation Guidance (`service-accommodation.png`). Section `#f4faf6` with `padding: clamp(48px,5.2vw,96px) clamp(20px,4.17vw,80px)`; container `maxWidth: clamp(600px,71.04vw,1364px)`; grid `repeat(3, 1fr)` with `gap: clamp(12px,1.4vw,24px)`; card padding `clamp(14px,1.25vw,22px)`, icon box `clamp(44px,3.4vw,60px)`.
- **Data flow:** `visible` → card `opacity` with `transitionDelay: 0.04 + index*0.04`s; `hovered` → inline colors/shadow; header uses injected `psFadeUp` classes `.ps-title` (.05s) and `.ps-sub` (.18s). Title gradient `from-brand-green via-[#028a3e] to-[#1e50d8]`.
- **Dependencies:** `next/image`, `react`.
- **Consumers:** `app/page.tsx`.
- **Notes:** The grid is fixed to 3 columns with no responsive breakpoint (`gridTemplateColumns: "repeat(3, 1fr)"` inline), so tiles get very cramped on phones instead of stacking. `Image fill` inside the small icon box relies on the box's `relative`; `sizes="64px"` is set. No CTA, no `/services` link, and titles keep their literal trailing periods ("Admission Guidance."). Eyebrow "Tailored Guidance", subtitle "Services tailored to perfectly fit your needs."

### `SearchSection.tsx`
[SearchSection.tsx]: Dark 50vh search band: full-width `SearchBar` (dark mode), recent-search pills, and a frosted-glass "Recent Searches" dropdown with per-item removal, "Clear all" and a Search action — all persisted to `localStorage["sph_recentSearches"]`.
- **Runtime:** client; hooks `useState` ×5, `useRef` ×4, `useEffect` ×3, `useCallback` ×3; one `setTimeout` (dropdown close) tracked in a ref.
- **Purpose:** Secondary search experience on the homepage (`app/page.tsx:46`, annotated `{/*PX TO VW VALUE CHANGE KRNI HAI*/}`). Note the page also renders a separate floating `SearchBar` over the hero.
- **Props:** none.
- **State & effects:** state — `searchValue` (""), `recentSearches` (`string[]`), `showDropdown`, `dropdownVisible`, `searchFocused`. Refs — `searchRef` (wrapper), `dropdownRef` (panel), `inputRef` (`HTMLInputElement`), `dropdownTimer` (`NodeJS.Timeout | null`). Effect 1 (mount): reads `localStorage.getItem("sph_recentSearches")` and `JSON.parse`s it inside `try/catch {}`. Effect 2 (deps `[searchFocused, recentSearches]`): clears any pending timer; if focused **and** `recentSearches.length > 0` → `showDropdown=true` then `requestAnimationFrame(() => setDropdownVisible(true))`; otherwise `dropdownVisible=false` and a 300 ms `setTimeout` sets `showDropdown=false` (so the exit animation can play); cleanup clears the timer. Effect 3 (mount): `document.addEventListener("mousedown", handleClick)` closes the dropdown when the click is outside both `searchRef` and `dropdownRef`; cleanup removes it.
- **Handlers:** `SearchBar` gets `onChange` (`setSearchValue`), `onFocus` (`setSearchFocused(true)`), `onKeyDown` (Enter → `handleSubmit`, Escape → close), `onSearch={handleSearchBarSubmit}`, `onClear` (clear value + refocus); recent pill `onClick` fills the value and refocuses; remove "×" `Button` `onClick={(e) => removeRecent(term, e)}` with `e.stopPropagation()` and `tabIndex={-1}` (`aria-label="Remove recent search"`); "Clear all" empties state **and** `localStorage.removeItem`; dropdown item `onClick` fills input, refocuses, closes; footer "Search" `Button` `onClick={handleSubmit}`. Several buttons also mutate styles on hover via `onMouseEnter`/`onMouseLeave`.
- **Functions:** `highlightMatch(text, query)` — escapes the query (`query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")`), splits the text and wraps matches in `<mark>` with a cyan gradient; `saveSearch(term: string)` (`useCallback`, dep `recentSearches`) — trims, dedupes, `slice(0, 5)`, sets state and `localStorage.setItem`; `removeRecent(term, e)`; `handleSubmit` (`useCallback`, deps `[searchValue, saveSearch]`) — no-ops when the value is blank, otherwise saves the trimmed term and closes the dropdown; `handleSearchBarSubmit(term)` — sets value, saves, closes.
- **Data flow:** localStorage ↔ `recentSearches` ↔ both the pill row and the dropdown; typing updates `searchValue` (controlled `SearchBar` via `value`/`onChange`). **No search is executed**: nothing navigates, no `/api/search`, no results list — the term is only stored.
- **Dependencies:** `next/image`, `react` (incl. `KeyboardEvent`, `MouseEvent as ReactMouseEvent`), `lucide-react` (`Clock`, `X`), `@/components/ui/searchbar` (`SearchBar`), `@/components/ui/Button`.
- **Consumers:** `app/page.tsx`.
- **Notes:** Background is a remote Unsplash URL (`https://images.unsplash.com/photo-1576091160550-2173dba999ef...`) — allowed by `remotePatterns` in `next.config.ts`. Inner wrapper is `absolute w-screen h-screen z-200` inside a `h-[50vh]` container, so it overflows a full viewport (`z-200` is an off-scale z-index utility). `highlightMatch` uses a `/g` regex and then calls `regex.test(part)` in a loop — `lastIndex` state makes highlighting skip alternate matches (real bug). Recent searches are duplicated in the pill row *and* the dropdown. Keys are the search terms (duplicates filtered), `JSON.parse` result isn't validated (a non-array blob would break `.map`). No `aria-expanded`/`combobox` semantics on the input.

### `TestimonialsSection.tsx`
[TestimonialsSection.tsx]: "What Our Students Say!" — homepage section wrapping the shared `<ThreeDCarousel>` with six student video cards (YouTube embed, quote, initial-avatar, name/role).
- **Runtime:** client (`"use client"`). It has no hooks/state of its own, but the directive is required because it passes function props (`renderItem`, `getItemKey`, `getSlideLabel`) to the client `ThreeDCarousel`.
- **Purpose:** Student testimonial carousel on the homepage (`app/page.tsx:42`). The default export is still named `TestimonialsSection3D`; the page imports it as `TestimonialsSection`.
- **Props:** none.
- **State & effects:** none here — the carousel's `rawIndex`, measured card width, reduced-motion check, touch tracking and all transforms live in `components/ui/threeDCarousel.tsx`.
- **Handlers:** none here. Prev/next, dot, card-click, keyboard (Left/Right/Home/End) and touch-swipe navigation are owned by `ThreeDCarousel`; this file only supplies content and labels.
- **Constants & types:** `testimonials` (6) `{ id, name, role, quote, video }` — Rimjhim Chandra (Samara State Medical University), Pushpanjali and Vanshika (Kabardino-Balkarian), S.K Sai Mandal (Kabardino-Balkarian), then Pushpanjali and Vanshika again (entries 5–6 duplicate 2–3, same video IDs). YouTube embeds: `GQE1qhbj-ag`, `pQTAnl8z6KQ` (×2), `BmQz4m1kgEY` (×2), `9wOFVvTJJ94`, all `?rel=0&modestbranding=1`. `type Testimonial = (typeof testimonials)[number]`; local `TestimonialCard({ testimonial, isActive })` holds the markup. The page overrides the shared defaults with `cardWidth={400}`, `cardHeight={420}` (scene height therefore `440`, ring radius `450` at desktop), while keeping `perspective=1400`, `0.8s` easing, card chrome, dots and arrows from `ThreeDCarousel`.
- **Data flow:** `ThreeDCarousel items={testimonials}` + `getItemKey={t => t.id}` + `renderItem={(t, { isActive }) => <TestimonialCard .../>}`. `isActive` appends `&autoplay=1&mute=1` to the active iframe and enables its pointer events; inactive iframes are mounted but not interactive. `regionLabel="Student testimonials"` and `getSlideLabel` expose the student name + slide number to assistive tech.
- **Dependencies:** `@/components/ui/threeDCarousel` only (raw `<iframe>` embeds; no `Button`, `next/image`, React hooks or `useState` import remain here).
- **Consumers:** `app/page.tsx`.
- **Notes:** Card layout after the readability pass: video is flush to the card's top/left/right edges (`top: 0`, `height: 55%` ≈ 231 px, `padding: 0`), with `borderRadius: 0` (square corners, no bottom curve) and a soft `0 8px 24px rgba(0,0,0,0.22)` shadow; the text area takes the bottom `45%` (≈189 px) with `padding: 11px 20px 15px` and `justify-between` (quote → divider → avatar/profile); the quote uses `text-sm leading-[22px]` (`line-clamp-3`, ≈66 px for three lines). This removed the old 12 px side padding + 16 px top gap around the video and made the card 400×420 instead of 360×450. All six YouTube iframes are still mounted simultaneously (heavy third-party payload); the active one autoplays muted and restarts whenever the active index changes because the `src` string changes. Duplicate testimonials/videos in the data remain. Compared with the old inline version, dot/card clicks now take the shortest rotation path, the radius follows the measured card width, and keyboard/swipe/reduced-motion/live-region support is inherited from the shared carousel. The quote's opening `"` is written as `&quot;` to satisfy `react/no-unescaped-entities`. `line-clamp-3` / `line-clamp-1` are core Tailwind v4 utilities.

### `univCard.tsx`
[univCard.tsx]: Single university tile — colored card with a clipped/peck top-right corner, centered logo, and a colored name label; hover reveals the folded-corner accent and scales the card.
- **Responsive (2026-11-24):** Name label floor 9px (was 7px); names still truncate by design.
- **Runtime:** **no `"use client"` directive**, yet it calls `useState` — it only works because every importer is a client component (`GloballyRecognizedUniversities`), so it is compiled into the client bundle. It cannot be imported by a server component as-is.
- **Purpose:** Presentational card used by the university grid; exported default `UnivCard`.
- **Props:** `UnivCardProps` imported (type-only) from `./GloballyRecognizedUniversities`: `{ univ: { id; name; logo; logoSize; cardBg; labelBg }; visible: boolean; index: number }`.
- **State & effects:** `isHovered` (default `false`) only; no effects.
- **Handlers:** `onMouseEnter`/`onMouseLeave` → `setIsHovered` → `Peck` `show` prop, `scale-[1.04]`, and `zIndex: isHovered ? 10 : 1` so the lifted card overlaps neighbours.
- **Functions:** `getColor(className: string)` — `className.match(/#(?:[0-9a-fA-F]{3,8})/)?.[0] ?? "#ffffff"` extracts the hex out of the `bg-[#…]` Tailwind class strings; `cardColor = getColor(univ.cardBg)`, `labelColor = getColor(univ.labelBg)`. `cutSize = "clamp(20px, 2.2vw, 42px)"`, `cutY = "clamp(25px, 2.2vw, 42px)"` feed both the `Peck` overlay and the `clipPath` polygon (`0 0 → calc(100% - cutSize) 0 → 100% cutY → 100% 100% → 0 100%`).
- **Constants & types:** logo box sized as a percentage of the design card: `width: ((univ.logoSize/253)*100).toFixed(1)%`, `height: ((univ.logoSize/375)*100).toFixed(1)%`, positioned at `left-1/2 top-[44%]`; label bar at `top-[86.67%]`, `h-[10.13%]`, `w-[90.5%]`, radius `clamp(6px,0.63vw,12px)`, white `font-['Inter']` `clamp(7px,0.63vw,12px)` truncated text. Card radius `clamp(12px,1.25vw,24px)`, shadow `0 8px 24px rgba(0,0,0,0.06)`, logo filter `drop-shadow(0 0 0.6px rgba(0,0,0,0.4))`, `aspect-253/375`.
- **Data flow:** props in only — `visible` → `translate-y-8/opacity-0` vs `translate-y-0/opacity-100` with `transitionDelay: index*0.07`s; `isHovered` → `Peck`, scale, z-index. No state leaves the component.
- **Dependencies:** `react` (`useState`), `next/image`, `./GloballyRecognizedUniversities` (`Peck` + `UnivCardProps`) — a circular import with the parent module.
- **Consumers:** `components/homepage/GloballyRecognizedUniversities.tsx` (rendered); `components/partner-with-us/ExclusiveUniversities.tsx` **imports it but never renders it** (unused import / dead dependency).
- **Notes:** Colour is transported as Tailwind class strings and re-parsed with a regex — any non-hex utility (e.g. `bg-white/50`) silently yields `#ffffff`. `Peck` measures its own box with `ResizeObserver`, so the SVG corner paints only after a layout pass (brief flash on first hover). `alt={univ.name}` is meaningful. The card is `cursor-pointer` but has no link/`onClick`, so it looks clickable and isn't. Aspect ratio assumes the Figma 253×375 basis, which is why the logo/label percentages are hard-coded.
- Homepage CMS (2026-11-13): every component rendered by the homepage exports `DEFAULT_CONTENT` (its original content as plain data) and accepts the same keys as optional props defaulting to it, so rendering with no props is identical to before (verified by markup comparison and `scripts/homepage-baseline.mjs`). Images render through `components/ui/OptionalImage` with the original as fallback; CTAs take `<name>Label` / `<name>Href` and render `ButtonLink` when an href is set. Confirmed link fixes (previously no-op buttons or 404s): Hero "Register Now" → /contact-us; MBBSAbroadHero "Register Now" → /contact-us and Samara/Ural cards → the existing university slugs; About "Read more" → /about-us; MBBSAbroad "Apply Now" → /contact-us; MBBSCountries "Register Now" → /contact-us; hero SearchBar chips Services → /about-us/services and Contact Us → /contact-us (`heroSearchBar.ts`). `ClassicHomePage.tsx` is the original composition (moved unchanged from app/(site)/page.tsx); `HomePageRenderer.tsx` renders CMS component instances with the same components (public mode) or selectable frames + hidden placeholders (editor mode) and exports `HOME_DEFAULTS` / `originalHomeSections`.
- Main Page fixes (2026-11-13): `HomePageRenderer` anchors the hero search bar to the hero (public: a `relative` wrapper around hero + bar; editor: inside the hero's frame, with its own selectable `display:contents` frame). Root cause of the floating bar: its `absolute top-123` had no positioned ancestor in the editor except the editor's `fixed inset-0` root (so it stayed put while the canvas scrolled), and in the CMS renderer it was anchored to `<main>`, not the hero. Without a visible hero the bar renders in flow (`IN_FLOW_SEARCH_CLASS`). `heroSearchAnchor()` is exported for the editor. `TestimonialsSection` / `FreshersPartyHighlights`: video links go through `lib/cms/youtube.ts` (watch, youtu.be, embed, shorts, live, nocookie, bare ID → embed URL; original player URLs unchanged); empty/invalid links render "Video unavailable" (no iframe, no Play); iframes have `loading="lazy"` and `referrerPolicy="strict-origin-when-cross-origin"` (admin pages send `Referrer-Policy: same-origin`, which YouTube embeds reject). Freshers `DEFAULT_CONTENT.videos[].id` now holds the original videos as embed URLs. `MBBSAbroad`: optional `cards` (CMS presentation cards: name, flag image + alt, emoji fallback, photo, own link falling back to `applyHref`); without `cards` it fetches the Countries catalogue exactly as before; `cardsFromCatalogue()` is the shared mapping.

- Mobile interactivity (2026-11-14, CLAUDE.md TASK 1): `useNearViewport.ts` — `useNearViewport(rootMargin, threshold)` returns `[ref, near]` (true once the element comes within `rootMargin` of the viewport; immediately when IntersectionObserver is missing) and `youTubePoster(id)` (img.youtube.com still image). YouTube players were created at page load and their scripts blocked the main thread (~17 s at 4× CPU), delaying and dropping mobile Navbar taps. `TestimonialsSection` now creates its players when the section is within 200 px of the viewport (cards show the still image until then); `AmbassadorSection` creates its player at its existing 30 %-visible autoplay trigger (it previously loaded twice). Same embed URLs, sizes and autoplay rules. Measurements: work/production-readiness/perf/.
- `MBBSAbroad` (2026-11-14): optional `initialCatalogue` (rows of the Countries catalogue read on the server) so the first paint already shows the catalogue cards; `ClassicHomePage`/`HomePageRenderer` take `catalogueCards` from `app/(site)/page.tsx`.

- Testimonials Tap Bridge focus (2026-11-23): the transient same-origin overlay is a named native button, without `aria-hidden` or a negative tab index. Activation hands its focus to the visible YouTube iframe before hiding; carousel effect cleanup uses the visible Next control. Only bridge-owned focus moves, with `preventScroll`. The 600 ms moved-frame protection remains; a focused button survives timeout until activation/blur so held Space can finish on keyup. No iframe lifecycle, playback coordinator, carousel layout, or data changes. Evidence: `work/TAP_BRIDGE_FOCUS_REPORT.md`.

- **Responsive polish (2026-11-25):** `GloballyRecognizedUniversities` — phones (<640px) use one 2-column grid (rows `display:contents`), sm+ keeps the 3×2 flex rows; `univCard` name label is bottom-anchored with `min-h` (same box when one line), 12px wrapping up to 3 lines below md, single truncated line + `title` from md. `HeroBanner` — above 1920px the copy is offset by `(100% − 1920px)/2` (centred 1920 frame); ≤1920 unchanged; search slot untouched. Eyebrow labels (`AboutSection`, `MeetOurTeam`, `EnrollNowSection`) have a 12px floor on phones/tablets.

<!-- graph:generated:start -->
## Generated dependency map

> Written by `npm run graph` (`tools/graph.mjs`). Everything between the `graph:generated` markers is overwritten on every run; edit the prose above instead. `npm run graph:check` fails when this block is stale.
> Covers 24 source file(s) in `components/homepage/`. Paths are repo-relative; `(type)` = `import type` only.

### `AboutSection.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/Button.tsx`, `components/ui/OptionalImage.tsx`
- Packages: `next/image`, `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`
- Assets: `/home/about-book-icon.svg`, `/home/about-check-blue.svg`, `/home/about-check-green.svg`, `/home/about-check-orange.svg`, `/home/about-graduation.jpg`

### `AmbassadorSection.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/homepage/useNearViewport.ts`, `components/ui/CoordinatedVideoFrame.tsx`, `lib/cms/youtube.ts`
- Packages: `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`

### `BigNewsSection.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/OptionalImage.tsx`
- Packages: `lucide-react`, `next/image`, `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`
- Assets: `/home/amurcontract.webp`, `/home/bignews-quote-close.svg`, `/home/bignews-quote-open.svg`, `/home/northcaucasiancontract.webp`, `/home/uralcontract.webp`

### `ClassicHomePage.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/homepage/AboutSection.tsx`, `components/homepage/AmbassadorSection.tsx`, `components/homepage/BigNewsSection.tsx`, `components/homepage/EnrollNowSection.tsx`, `components/homepage/ExpertCounsellingSection.tsx`, `components/homepage/FreshersPartyHighlights.tsx`, `components/homepage/GloballyRecognizedUniversities.tsx`, `components/homepage/HeroBanner.tsx`, `components/homepage/LatestBlogs.tsx`, `components/homepage/MBBSAbroad.tsx`, `components/homepage/MBBSAbroadHero.tsx`, `components/homepage/MBBSCountries.tsx`, `components/homepage/Marquee.tsx`, `components/homepage/MeetOurTeam.tsx`, `components/homepage/OurStrength.tsx`, `components/homepage/PersonalisedServices.tsx`, `components/homepage/SearchSection.tsx`, `components/homepage/TestimonialsSection.tsx`, `components/homepage/heroSearchBar.ts`, `components/ui/searchbar.tsx`, `lib/cms/blogs/latest.ts` (type)
- Consumers (1): `app/(site)/page.tsx`

### `EnrollNowSection.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/OptionalImage.tsx`
- Packages: `next/image`, `next/link`, `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`
- Assets: `/contact-us/chairs.jpg`, `/home/enroll-bg-pattern.png`

### `ExpertCounsellingSection.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/about-us/LocationMap.tsx`, `components/ui/OptionalImage.tsx`, `components/ui/form.tsx`
- Packages: `next/image`, `react`
- Consumers (4): `components/about-us/page.tsx`, `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`, `components/site-pages/SitePageRenderer.tsx`
- Assets: `/home/cap.svg`, `/home/flight.svg`

### `FreshersPartyHighlights.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/Button.tsx`, `components/ui/CoordinatedVideoFrame.tsx`, `components/ui/OptionalImage.tsx`, `lib/cms/youtube.ts`
- Packages: `next/image`, `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`
- Assets: `/home/party-channel-thumb.jpg`, `/home/party-video1.jpg`, `/home/party-video2.jpg`, `/home/party-yt-wordmark.svg`, `/home/partyEight.webp`, `/home/partyEleven.webp`, `/home/partyFifteen.webp`, `/home/partyFive.webp`, `/home/partyFour.webp`, `/home/partyFourteen.webp`, `/home/partyNine.webp`, `/home/partySeven.webp`, `/home/partySix.webp`, `/home/partySixteen.webp`, `/home/partyTen.webp`, `/home/partyThirteen.webp`, `/home/partyThree.webp`, `/home/partyTwelve.webp`, `/home/partyone.webp`, `/home/partytwo.webp`

### `GloballyRecognizedUniversities.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/homepage/univCard.tsx`, `components/ui/OptionalImage.tsx`, `lib/image-source.ts`
- Packages: `next/image`, `react`
- Consumers (3): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`, `components/homepage/univCard.tsx`
- Assets: `/home/partner/logo-eeu.png`, `/home/partner/logo-ibsu.png`, `/home/partner/logo-kbsu.png`, `/home/partner/logo-novosibirsk.png`, `/home/partner/logo-samara.png`, `/home/partner/logo-ural.png`, `/home/univ-campus.jpg`
- Fetches: `GET /api/content/universities` -> `app/api/content/[type]/route.ts`
- Hazards: import-cycle: member of cycle #1

### `HeroBanner.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/Button.tsx`, `lib/image-source.ts`
- Packages: `lucide-react`, `next/image`, `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`
- Assets: `/home/hero-bg.jpg`

### `HomePageRenderer.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/cms/universitySectionRegistry.tsx`, `components/homepage/AboutSection.tsx`, `components/homepage/AmbassadorSection.tsx`, `components/homepage/BigNewsSection.tsx`, `components/homepage/EnrollNowSection.tsx`, `components/homepage/ExpertCounsellingSection.tsx`, `components/homepage/FreshersPartyHighlights.tsx`, `components/homepage/GloballyRecognizedUniversities.tsx`, `components/homepage/HeroBanner.tsx`, `components/homepage/LatestBlogs.tsx`, `components/homepage/MBBSAbroad.tsx`, `components/homepage/MBBSAbroadHero.tsx`, `components/homepage/MBBSCountries.tsx`, `components/homepage/Marquee.tsx`, `components/homepage/MeetOurTeam.tsx`, `components/homepage/OurStrength.tsx`, `components/homepage/PersonalisedServices.tsx`, `components/homepage/SearchSection.tsx`, `components/homepage/TestimonialsSection.tsx`, `components/homepage/heroSearchBar.ts`, `components/ui/searchbar.tsx`, `lib/cms/blogs/latest.ts` (type), `lib/cms/homepage/content.ts` (type), `lib/cms/homepage/props.ts`, `lib/cms/homepage/registry.ts`
- Packages: `react`
- Consumers (2): `app/(site)/page.tsx`, `components/cms/homepage/HomepageEditorClient.tsx`

### `LatestBlogs.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/Button.tsx`, `components/ui/OptionalImage.tsx`, `lib/cms/blogs/latest.ts` (type)
- Packages: `next/image`, `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`
- Assets: `/home/blog-book-icon.svg`

### `MBBSAbroad.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/Button.tsx`, `lib/image-source.ts`
- Packages: `lucide-react`, `react`
- Consumers (4): `components/cms/pages/CmsPageEditor.tsx`, `components/cms/pages/FieldEditor.tsx`, `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`
- Assets: `/home/mbbs-abroad-flag-russia.png`, `/home/mbbs-abroad-georgia.jpg`, `/home/mbbs-abroad-kazakhstan.jpg`, `/home/mbbs-abroad-kyrgyzstan.jpg`, `/home/mbbs-abroad-russia.jpg`, `/home/mbbs-abroad-uzbekistan.jpg`
- Fetches: `GET /api/content/countries` -> `app/api/content/[type]/route.ts`

### `MBBSAbroadHero.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/Button.tsx`, `components/ui/OptionalImage.tsx`
- Packages: `next/image`, `next/link`, `react`
- Consumers (8): `app/(site)/collections/blog/page.tsx`, `app/(site)/web-stories/page.tsx`, `components/cms/previewSection.tsx`, `components/countries/CountryLandingPage.tsx`, `components/countries/CountryRoute.tsx`, `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`, `components/site-pages/SitePageRenderer.tsx`
- Assets: `/home/mbbs-bg-pattern.jpg`, `/home/mbbs-georgia.webp`, `/home/mbbs-kazakhstan.webp`, `/home/mbbs-nepal.webp`, `/home/mbbs-russia.webp`, `/home/mbbs-uzbekistan.webp`

### `MBBSCountries.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/Button.tsx`, `components/ui/OptionalImage.tsx`
- Packages: `next/image`, `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`
- Assets: `/home/globe-image.png`

### `MBBSHeroSection.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/Button.tsx`
- Packages: `lucide-react`, `react`
- Consumers: none (orphan)

### `Marquee.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/OptionalImage.tsx`
- Packages: `next/image`, `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`
- Assets: `/home/partner/amur.svg`, `/home/partner/bau.svg`, `/home/partner/dtmu.svg`, `/home/partner/easteuropian.svg`, `/home/partner/europeanuniveristy.svg`, `/home/partner/grigol.svg`, `/home/partner/gruni.svg`, `/home/partner/jalalabadinternational.svg`, `/home/partner/jalalabadstate.svg`, `/home/partner/kabardinobalkarian.svg`, `/home/partner/kazanfederal.svg`, `/home/partner/kazanstate.svg`, `/home/partner/logo-ibsu.png`, `/home/partner/ncsa.svg`, `/home/partner/novosibirsk.svg`, `/home/partner/oshinternational.svg`, `/home/partner/oshstate.svg`, `/home/partner/samarastatemedical.svg`, `/home/partner/ural.svg`
- Fetches: `GET /api/content/universities` -> `app/api/content/[type]/route.ts`

### `MeetOurTeam.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/OptionalImage.tsx`, `types/interfaces.ts`
- Packages: `next/image`, `react`
- Consumers (4): `components/about-us/page.tsx`, `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`, `components/site-pages/SitePageRenderer.tsx`
- Assets: `/home/team-amy.jpg`, `/home/team-chloe.jpg`, `/home/team-ethan.jpg`, `/home/team-kara.jpg`, `/home/team-leo.jpg`, `/home/team-nadia.jpg`, `/home/team-paul.jpg`, `/home/team-ruth.jpg`, `/home/team-sam.jpg`, `/home/team-uma.jpg`, `/home/team-will.jpg`, `/home/team-yara.jpg`

### `OurStrength.tsx`
- Runtime: client · Kind: module
- Packages: `lucide-react`, `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`

### `PersonalisedServices.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/OptionalImage.tsx`
- Packages: `next/image`, `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`
- Assets: `/home/service-accommodation.png`, `/home/service-admission.png`, `/home/service-arrival.png`, `/home/service-food.png`, `/home/service-onetoone.png`, `/home/service-student.png`, `/home/service-travel.png`, `/home/service-university.png`, `/home/service-visa.png`

### `SearchSection.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/ui/Button.tsx`, `components/ui/OptionalImage.tsx`, `components/ui/searchbar.tsx`
- Packages: `lucide-react`, `next/image`, `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`

### `TestimonialsSection.tsx`
- Runtime: client · Kind: module
- Dependencies: `components/homepage/useNearViewport.ts`, `components/ui/CoordinatedVideoFrame.tsx`, `components/ui/threeDCarousel.tsx`, `lib/cms/youtube.ts`, `lib/video-playback.ts`
- Packages: `react`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`

### `heroSearchBar.ts`
- Runtime: shared · Kind: module
- Dependencies: `components/ui/searchbar.tsx`
- Consumers (2): `components/homepage/ClassicHomePage.tsx`, `components/homepage/HomePageRenderer.tsx`

### `univCard.tsx`
- Runtime: shared · Kind: module
- Dependencies: `components/homepage/GloballyRecognizedUniversities.tsx`
- Packages: `next/image`, `react`
- Consumers (1): `components/homepage/GloballyRecognizedUniversities.tsx`
- Hazards: import-cycle: member of cycle #1

### `useNearViewport.ts`
- Runtime: client · Kind: module
- Packages: `react`
- Consumers (2): `components/homepage/AmbassadorSection.tsx`, `components/homepage/TestimonialsSection.tsx`

<!-- graph:generated:end -->
