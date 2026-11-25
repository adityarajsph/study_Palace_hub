# REMEDIATION-LOG.md — Production-Readiness Audit (2026-11-22)

Records every correction made during this audit: issue, root cause, severity, files modified,
exact correction, regression test, before/after results, and remaining risk.

Environment used for verification: isolated test server `http://localhost:3400` (Next dev mode,
`NEXT_DIST_DIR=.next-test-audit`, `DATABASE_URL=studypalace_test`) and production-build server
`http://localhost:3300` (`NEXT_DIST_DIR=.next-audit-1122`, production mode). The genuine
`studypalace` database and the owner's port-3000 server were not touched.

---

## R-001 — `test:country-pages` crashed and leaked its fixtures on inactive countries

- **Issue ID:** AUD-014 (new finding, test-infrastructure defect)
- **Severity:** P2 (breaks a permanent regression suite; caused cross-run fixture pollution)
- **Symptom:** `npm run test:country-pages` crashed with an unhandled
  `page.waitForResponse: Timeout 30000ms exceeded` (reproduced 2/2 runs) and left a
  `cms_pages` row (`country-<id>`) behind, so the next run aborted on its own state guard.
- **Root cause (evidence):**
  1. The test database contains 4 residual synthetic countries from 2026-11-18
     (`zz-csrf2`, `zz-test-mwlrvy7a`, `zz-test-mwls1vse`, `zz-test-mwlsy3ia` — known issue
     TEST-005; not deleted, ownership documented in TEST-MATRIX.md). All four have
     `is_active = false`; one has `sort_order = 1`, so it is the FIRST country processed.
  2. For inactive countries the editor correctly disables publishing:
     `components/cms/records/CountryPageEditorClient.tsx:257` —
     `disabled={saving || !country.isActive}` with tooltip "Activate this country before publishing".
     Application behaviour is correct by design.
  3. The suite did not skip inactive countries: Playwright's click on the disabled Publish button
     timed out, `publish()`'s still-pending `waitForResponse` promise rejected *unhandled* after
     `step()` had already caught the click error, and the unhandled rejection killed the process
     before its `finally` cleanup — leaking the created page fixture.
- **Files modified:** `scripts/test-country-pages.mjs`
- **Correction:**
  1. Inactive countries are now skipped before the loop (`countries = countries.filter(c => c.is_active)`),
     with a console note listing the skipped slugs and the assertion updated to
     "no active countries in the test database".
  2. All three `waitForResponse` promise variables in `act()` / `publish()` (draft/publish PUT,
     confirm-and-publish PUT) now attach a no-op `.catch(() => {})` so a click failure can never
     strand a late rejection that would crash the run ahead of its cleanup.
- **Regression test:** the suite itself (fixed in place); verified by running with
  `COUNTRY_PAGES_ONLY=<the four zz slugs>` → clean exit "no active countries in the test
  database" (before: crash + leaked fixture), then the full run.
- **Before/after:** before — crash, `countryPagesLeft: 1` residue, exit 1; after —
  **19/19 real countries PASSED, 0 failed, `countryPagesLeft: 0`**, exit 0.
- **Remaining risk:** none for the suite. The 4 residual synthetic countries remain in
  `studypalace_test` (TEST-005, owner decision pending); they no longer affect this suite.

## R-002 — APP-008: homepage horizontal overflow of ~20px at 1024–1230px

- **Issue ID:** APP-008 (known issue; fix now authorized and implemented)
- **Severity:** P3 (layout defect at a common desktop width)
- **Symptom (re-verified 2026-11-22 on the fresh production build, port 3300):**
  `document.documentElement.scrollWidth − clientWidth = 20px` at 1024px; six MBBS Abroad
  card divs end at x=1044. 0px at 320/390/768/1440/1920px.
- **Root cause (evidence):** `components/homepage/MBBSAbroad.tsx` card class
  `w-full sm:75 md:w-92` — the card is fixed 368px (`md:w-92`) from 768px up, while the grid is
  `sm:grid-cols-2 lg:grid-cols-3` with `minmax(0,1fr)` tracks. In the lg range (≥1024px) each
  track is `floor((V − 2·4.17vw − 2·gap)/3)`, which is below 368px for V ≲ 1231px — the fixed-width
  card overflows its track and the page scrolls horizontally (worst at 1024px: 20px).
  (`sm:75` was additionally an invalid Tailwind utility — no property — silently doing nothing,
  part of documented issue APP-007.)
- **Files modified:** `components/homepage/MBBSAbroad.tsx`
- **Correction:** card class is now `w-full md:w-92 lg:max-w-full` — the card fills its track
  wherever the track is narrower than 368px and keeps its exact designed 368px everywhere the
  track is wider (≥ ~1231px), i.e. the design is unchanged at 768–1023 and 1240+; only the broken
  1024–1230 range changes (cards shrink proportionally instead of bleeding past the viewport).
  The invalid `sm:75` utility was removed (APP-007 policy: clean up in touched files).
- **Regression test:** added to `scripts/test-qa-regressions.mjs` as permanent checks
  `4. APP-008: homepage has no horizontal overflow at 1024/1100/1230px` — asserts
  `scrollWidth − clientWidth ≤ 0` after scrolling the page (lazy content laid out).
- **Before/after:** before — 20px overflow at 1024 (measured); after — **0px at
  1024/1100/1230/1240/768/900/1440/1920/390** (measured on the dev server after the fix).
- **Remaining risk:** none known; visual proportion of cards at 1024–1230 differs slightly
  (cards now match track width instead of bleeding).

## R-003 — `test:admin-navigation` stale after the intentional admin-sidebar redesign

- **Issue ID:** AUD-015 (new finding, test-maintenance debt; TEST-003 pattern)
- **Severity:** P3 (permanent regression suite red against intended UX)
- **Symptom:** `npm run test:admin-navigation` failed checks 1, 2 and 4 deterministically
  (locator timeouts, `1 !== 0`, `width 264 !== 272`) while the dashboard itself worked
  (checks 3/5 and "no page errors" passed).
- **Root cause (evidence):** the admin sidebar was intentionally redesigned —
  `components/cms/AdminSidebar.tsx` (4 sections "Overview / Content management /
  Website appearance / Assets", collapsible groups persisted via localStorage
  `admin-nav-groups` and defaulting to closed, search, 264 px expanded width documented in the
  file header, "Lead Management"/"Homepage"/"Countries" top-level labels) — while
  `scripts/test-admin-navigation.mjs` still encoded the previous static 272 px sidebar with
  seven sections and old labels ("Leads", "All Countries", "Global Components Footer", …).
  The redesigned sidebar keeps collapsed group children mounted (grid-template-rows animation),
  unlike the old unmount-on-collapse.
- **Files modified:** `scripts/test-admin-navigation.mjs`
- **Correction (expectations re-captured to the source-of-truth `SECTIONS` data; no behavioral
  assertion weakened):**
  1. Constants updated: 4 section headings; Website Pages list without the sidebar-hidden
     duplicates ("Home"/"Countries"/"Blog"); `EDITOR_PAGES` labels ("Homepage",
     "Listing Page Designer" for `/admin/dashboard/pages/blog`).
  2. `expandAll` now expands every admin group plus the Website Pages subgroups — groups persist
     per-context state and default to collapsed, so the suite no longer depends on defaults.
  3. Group-toggle assertions wait ~300 ms for the localStorage→custom-event→render commit, and
     the collapsed assertion checks zero rendered height (`#admin-group-gallery`) instead of DOM
     removal (children stay mounted by design).
  4. All `Countries` locators use `exact: true` (substring matching collided with
     "Total Countries"); content-offset assertions updated 272→264 px; the independent-scroll
     assertion now targets the inner "Admin navigation" `<nav>` (the scrolling container moved
     there in the redesign).
  5. The failure reporter keeps the first 8 error lines (diffs were previously truncated to one).
- **Regression test:** the suite itself; final run **6/6 PASS** (sidebar structure, all 16 editor
  destinations, active highlighting + Back/Forward/refresh, drawer/responsive at
  320/375/390/768/1024/1440/1920, auth redirects + sign-out, zero page errors).
- **Remaining risk:** none for the suite. Note the redesigned dashboard legitimately shows the
  4 residual synthetic countries ("Inactive countries: 4") in the isolated test copy — TEST-005
  evidence, untouched.

## R-004 — /about-us/services built-in intro had drifted from its CMS component (mobile markup + publish parity)

- **Issue ID:** AUD-016 (new finding, P3 — mobile presentation inconsistency + broke the
  publish-parity guarantee)
- **Symptom:** `test:website-pages` check 2 ("Our Services") failed: publishing the unedited
  services page produced markup that differs from the built-in page (`published.sig !== classic.sig`).
- **Root cause (evidence):** the same intro exists three times:
  1. `components/site-pages/DropCapIntro.tsx:75,79` (CMS publish path via SitePageRenderer) —
     responsive pair: mobile `block sm:hidden` paragraph + desktop `hidden sm:block` drop-cap paragraph;
  2. `components/about-us/page.tsx:43,47` (About Us built-in) — same responsive pair;
  3. `app/(site)/about-us/services/page.tsx:46` (Services built-in) — the OLD single-paragraph
     markup only (no mobile variant, desktop paragraph without `hidden sm:block`), which the
     DropCapIntro doc comment says it mirrors ("Renders exactly the markup those pages wrote
     inline"). The Services page had drifted from the component extracted from it.
- **Impact:** the built-in /about-us/services shows the drop-cap presentation on mobile (About Us
  shows the continuous-text variant there), and an unedited CMS publish could not reproduce the
  original page byte-for-byte (the parity invariant the Website Pages feature promises).
- **Files modified:** `app/(site)/about-us/services/page.tsx`
- **Correction:** the built-in page now renders `<DropCapIntro {...SERVICES_INTRO_DEFAULTS} />`
  (the exact component and defaults the publish path uses) instead of the drifted inline copy —
  identical markup by construction, no duplicated source, and the unused `HeadingOfCard` import
  removed.
- **Regression test:** `test:website-pages` check 2 (publish-reproduces-original assertion).
- **Before/after:** before — check 2 failed for "Our Services" (2/2 runs); after —
  **26/26 PASS** (`rowsLeft: 0`, `mediaLeft: 0`).
- **Remaining risk:** none known; the services intro now renders the responsive mobile variant
  on small screens (consistent with About Us).

---

## Corrections made during earlier sessions (referenced, not re-done here)

See `KNOWN_ISSUES.md` §A/B for the history of APP-001…APP-007 and the blog deletion-marker
work; this audit re-verified the current state (see SECURITY-AUDIT.md and TEST-MATRIX.md).
