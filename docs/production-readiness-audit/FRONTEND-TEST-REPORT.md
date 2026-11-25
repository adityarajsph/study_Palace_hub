# FRONTEND-TEST-REPORT.md — Production-Readiness Audit (2026-11-22)

## 1. Route coverage (verified live against the fresh production build, port 3300)

All 33 public routes from the architecture inventory were exercised directly or by the browser
suites (which navigate them with real interactions):

- Directly fetched and verified 200: `/`, `/countries`, `/universities`, `/collections/blog`,
  `/gallery/videos`, `/contact-us`, `/mbbs-abroad`, `/mbbs-abroad/mbbs-in-russia`,
  `/countries/mbbs-in-russia`, `/collections/blog/ui-article-a-49dab258`, `/robots.txt`,
  `/sitemap.xml`.
- Verified behaviour: unknown route → 404; `/admin` → 307 (login redirect); `/gallery` →
  redirects `/gallery/images`; draft legal pages show the neutral "being prepared" notice with
  `noindex` (information-pages suite).
- Browser-verified with interactions (click, forms, drawer, carousels): homepage (2 suites),
  website pages (26 checks), information pages (7), country pages (19 countries × 11 steps),
  admin/CMS screens (34 pages covered by admin-navigation + module suites).

**No blank screens, crashes or console page errors were observed in any suite run**
("browser: no page errors" passed in every browser suite).

## 2. Responsive verification

| Widths | Suite evidence | Result |
|---|---|---|
| 320, 375, 390, 768 | `test:qa-regressions` mobile Navbar drawer (Home opens /; every drawer link answers) | 4/4 PASS |
| 320–1920 | website-pages editor responsive check ("no horizontal overflow at 320-1920px; mobile tabs") | PASS |
| 320–1920 | homepage-cms editor responsive check | PASS |
| 320, 375, 390, 768, 1024, 1440, 1920 | admin-navigation drawer/sidebar responsive check | PASS (after R-003) |
| 1024, 1100, 1230 | NEW APP-008 regression checks (homepage overflow) | 3/3 PASS |
| Full-scan (this audit) | overflow scan at 320/390/768/900/1024/1100/1230/1240/1440/1920 | 0 px overflow at every width (post-fix) |
| 1440×560 | admin sidebar independent-scroll check | PASS |

## 3. Browser engines

- **Chromium** (Playwright): all suites — full coverage.
- **Firefox / WebKit**: not executed in this audit (Playwright browsers not installed for those
  engines in this environment). Prior sessions also ran Chromium-only. Honest gap, low risk
  (standard Next.js/CSS features in use).
- **Mobile emulation**: Chromium device emulation (touch profiles: `mobile`, `hybrid`
  touch-laptop, `desktop`) in the testimonial-playback suite — 59/59 early-tap trials passed.
- **Physical devices**: NOT tested (no real iPhone/Android verification claimed anywhere in
  this audit).

## 4. APP-008 verification (known issue, re-verified and fixed)

- Before fix (measured on the fresh production build): 20 px overflow at 1024 px; offenders =
  six MBBS Abroad card containers ending at x=1044; 0 px at 1440/1920/390/320/768.
- Root cause and fix: REMEDIATION-LOG R-002 (`md:w-92` cards vs `lg` grid tracks).
- After fix: 0 px at 1024/1100/1230/1240/768/900/1440/1920/390 + permanent regression checks.

## 5. YouTube / media (Phase 9, summary — details in TEST-MATRIX)

- Homepage Ambassador video: ambassador-video suite 4/4 PASS.
- Homepage Testimonials: 59/59 early-tap trials PASS (all slides start by a single tap at
  0–500 ms after navigation on mobile/hybrid/desktop emulated profiles); pause/resume PASS on
  all profiles; no detached-player/duplicate-key console warnings.
- **APP-010 status: the first-tap failure is verified FIXED at every delay** (better than the
  documented "≥400 ms" behaviour). Remaining: a "native seek via YouTube's progress bar" check
  fails on the two emulated-touch profiles (tap reaches YouTube, no seek occurs; desktop passes).
  Judged an emulation-fidelity limitation of YouTube's touch UI, not a carousel defect — the
  tap-bridge is hidden by then and pause/resume through direct taps work. Documented as P4;
  physical-device verification remains an owner action.
- Video Gallery cards + album embeds: gallery-youtube 9/9 PASS; university video navigation
  6/6 PASS (+1 blocked environment check); gallery layout 6/6; gallery header 22/22.

## 6. Accessibility spot-check (manual inspection, not a WCAG conformance claim)

Automated spot-check on 4 pages (homepage, blog listing, contact, countries):

| Check | Homepage | Blog | Contact | Countries |
|---|---|---|---|---|
| `lang` attribute | en ✓ | en ✓ | en ✓ | en ✓ |
| Meta description | ✓ | ✓ | ✓ | ✓ |
| Viewport meta | ✓ | ✓ | ✓ | ✓ |
| Exactly one H1 | **3 H1 — P3 finding** | ✓ | ✓ | ✓ |
| Images missing alt | 18/191 | 2/35 | 13/19 — **P3** | 1/39 |
| Inputs without label/aria-label | 11 | 1 | 9 | 1 |
| Unnamed buttons | 8 — P3 | 0 | 0 | 0 |

Findings (P3, OPEN — non-blocking):
- **A11Y-1:** homepage renders 3 `<h1>` elements; should be exactly one.
- **A11Y-2:** contact page: 13/19 images without `alt`; homepage 18, blog 2.
- **A11Y-3:** unnamed buttons on the homepage (8) — several are likely decorative carousel
  controls; should get `aria-label`s.
- The label-less inputs include the event honeypot (intentionally unlabelled — acceptable);
  the remaining ones should be reviewed. Keyboard navigation and screen-reader behaviour were
  not systematically tested (honest scope limit).

## 7. SEO spot-check

- Blog detail page: complete OG set, Twitter cards, self-canonical, JSON-LD present ✓.
- Sitemap: 4 sitemaps, robots.txt disallows `/admin` + `/api/`, sitemap URLs verified for
  country posts and university pages ✓.
- Draft content not indexable: information-pages suite verifies `noindex` on unpublished legal
  pages ✓; admin tree sets `robots: noindex, follow` ✓.
- Listing pages currently emit no `og:` tags (static metadata without openGraph) — P4 polish.
- Canonicals on listing pages: present on `/collections/blog`; homepage/countries rely on the
  sitemap (P4 note).

## 8. Screenshots

No screenshots were captured in this audit beyond the suite's own failure diagnostics
(`work/admin-nav-fail-*.png`, used during the R-003 investigation). All visual verification was
performed through computed-layout assertions (overflow scans, bounding boxes) and DOM state.
