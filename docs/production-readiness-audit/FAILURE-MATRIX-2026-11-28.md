# FAILURE-MATRIX-2026-11-28.md — The 20 failed scripts: cause and current status

Baseline: `C:\Users\hkhar\studypalace-migration-package\reports\TEST-REPORT-2026-11-28.md` and `reports\test-logs\summary.json`
(54 scripts: 34 passed, 20 failed). An earlier draft of this file listed only 9 scripts, because it was built from
`work/*.json` alone. That draft is replaced here.

Rerun environment: isolated restore `sph_restore_20261128_084701_test` (copy of `studypalace` taken 2026-11-28 08:47,
admin rows anonymised, test marker added), dev test server on :3230 and production build on :3330, both on that copy.
Scheduled publishing is disabled (`SCHEDULED_PUBLISHING_ENABLED` unset), as decided for this release.

| # | Script | Original failure | Root cause (evidence) | Category | Action taken | Current result |
|---|---|---|---|---|---|---|
| 1 | blog-browser | card on /collections/blog does not link to the article | Test expected `/collections/blog/<slug>`. Since the root-slug migration articles live at `/<slug>`; the old URL answers 308 (verified with curl) | Test defect (stale) | Assertion updated to `href="/<slug>"` in `test-blog-workspace.mjs` (blog-browser delegates to it) | **PASS** |
| 2 | university-http | DELETE media returned 200, test expected 502 | DELETE now moves a file to the Trash and makes no storage call; storage failures happen at purge (`lib/cms/media-service.ts`). Test predates the trash/purge design | Test defect (stale) | None yet (needs the test rewritten to inject the failure at purge) | FAIL (unchanged) |
| 3 | kazan-legacy-browser | private preview shows Samara sample content | Kazan's inherited CMS content contains Samara sample copy | Real content defect | None (owner approval required) | Not rerun |
| 4 | kazan-workflow | TimeoutError | Not diagnosed | Unknown | None | Not rerun |
| 5 | builder-save | null page id (seeded state) | Expects a clean fixture state | Fixture conflict | None (needs clean Environment A) | Not rerun |
| 6 | country-pages | country pages already exist in copy | Expects empty CMS tables; a data copy contains them | Fixture conflict | None (needs clean Environment A) | Not rerun |
| 7 | homepage-cms | homepage CMS page already exists | Same | Fixture conflict | None | Not rerun |
| 8 | main-page-fixes | homepage/footer page already exists | Same | Fixture conflict | None | Not rerun |
| 9 | global-footer | social URLs not deep-equal | Rerun stops earlier on its own guard: "isolated test DB must not already contain these fixture pages" | Fixture conflict | None | FAIL (fixture guard) |
| 10 | collections-overview | Save Draft `locator.waitFor` 60 s timeout | Reproduced; not diagnosed | Unknown | None | FAIL (reproduced) |
| 11 | website-pages | Website Pages rows already exist | Expects empty tables | Fixture conflict | None | Not rerun |
| 12 | event-permanent-delete | sitemap check 21-25 failed; check 18 BLOCKED | (a) Test expected `/collections/events/<slug>` in the sitemap; events are at `/<slug>` (sitemap verified). (b) Check 18 must create a trigger; the app role correctly cannot | (a) Test defect (stale); (b) permission by design | (a) Paths updated to root URLs inside check 21-25. (b) Run with the administrative harness connection (app server unchanged) | **PASS** 31/31 (admin harness); 30 + 1 BLOCKED with the app role |
| 13 | global-navbar | `header a.nb-login` not found | The Navbar Login is now a `<button aria-haspopup>` that opens a menu, not a link to /admin/login | UI changed vs test; intent unknown | None (owner/product decision) | FAIL (reproduced) |
| 14 | university-cleanup | "country missing" ×3; Samara text on Kazan | Data is correct (country_id → Russia for all 99). Inherited pages have no country in the text and their URLs have no country segment. Kazan text has Samara sample copy | Test expectation + real content defect | None (owner approval) | Not rerun |
| 15 | homepage-baseline | `work/homepage-baseline/desktop.json` missing | Baseline file never captured | Missing artefact | Not fabricated | Not rerun |
| 16 | blog-cms | 6 checks failed, incl. scheduler secret | Scheduler checks deferred. Remaining failures use `/collections/blog/<slug>` URLs (stale after root-slug migration), and the SEO check needs article B, which only the deferred scheduler check creates | Deferred + test defect (stale) | 2 scheduler checks now report DEFERRED | FAIL: 8 PASS, 6 FAIL, 2 DEFERRED |
| 17 | image-optimization | unauthorized uploads accepted; stray files | **Security defect:** media routes checked only for a signed-in admin, never RBAC, so an admin with no media permission could upload (403 expected, 201 returned). Stray files came from uploads whose 30 s client timeout expired while the server still stored them | Application defect + test timeout | `authorizeAdminSession` now requires `cms.media.read`/`cms.media.write`; upload timeout 180 s; cleanup includes rows owned by temp admins | **PASS** 17/17 |
| 18 | migrations | permission denied to create database | Runtime role has no CREATEDB (correct) | Permission by design | Run with the administrative connection for the disposable DB only | Chain applies, re-run is a no-op, ledger 18/18, 924 schema items each. FAIL only on 4 CHECK constraints written in an equivalent form (`ANY(ARRAY[...::text])` vs `ANY((ARRAY[...])::text[])`) that the test's known-equivalent list does not include |
| 19 | blog-workspace | card links to the article | Same as #1 | Test defect (stale) | Same fix | **PASS** |
| 20 | mobile-testimonial-playback | YouTube native seek did not move | Emulated-touch YouTube UI (external) | External service limitation | None | Not rerun |

## Additional suites rerun (regression for the changes made)

| Suite | Environment | Result |
|---|---|---|
| auth-security | dev and production build | 12/12 both |
| security | dev | PASS. Production build: stops at the unsafe-SVG upload with 503, the intended fail-closed refusal of local storage in production |
| safety | dev | PASS |
| cloudinary-media-api (mocked Cloudinary, not live) | dev | 19/19. C17's cross-site step now uses a signed-in admin (it previously sent an anonymous request, which tests the session check, not CSRF) |
| university-images | dev | PASS |
| blog-admin-ui | dev | 6 PASS, 1 DEFERRED (schedule) |
| security-headers | dev 6/6; production 5/6 | Production 2a: console messages are YouTube's own iframe CSP (`script-src 'unsafe-inline'` is not this site's policy); known intermittent TEST-006 |
| qa-regressions | production | 11 PASS, 3 FAIL: the published homepage CMS content links to `/universities/novi-sad-university` (404). Stored in `cms_sections.content` and 4 `cms_page_versions` rows; the code default was already corrected. Content edit needs owner approval |
| blog-permanent-delete (not in the 54) | dev | 15 PASS, 3 FAIL (table width at 1280–1920, legacy original article 10d, UI timeout 12b). Its stale redirect path and its schedule fixture were corrected |

## Summary of the 20

- Now passing: 4 (blog-browser, blog-workspace, event-permanent-delete, image-optimization).
- Unblocked but still failing: migrations (the CREATEDB blocker is gone; it fails only on the 4 equivalent CHECK texts).
- Reproduced and explained, not fixed: university-http (stale), global-navbar (UI change), blog-cms (stale + deferred), global-footer (fixture), collections-overview (undiagnosed), migrations (equivalence list).
- Not rerun: kazan-legacy-browser, kazan-workflow, builder-save, country-pages, homepage-cms, main-page-fixes, website-pages, university-cleanup, homepage-baseline, mobile-testimonial-playback. Six of these need a clean, empty migrated database (Environment A), which was not built in this pass.
