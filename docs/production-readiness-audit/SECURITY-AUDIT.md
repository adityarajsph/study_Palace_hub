# SECURITY-AUDIT.md — Production-Readiness Audit (2026-11-22)

Scope: the local StudyPalaceHub application and its positively identified isolated test
environment (`studypalace_test`, ports 3300/3400 started by this audit). No external systems
were probed. Testing was controlled, non-destructive, and used synthetic accounts/records.

Evidence classes: **[S] source reviewed · [T] test executed · [R] vulnerability reproduced ·
[F] fix implemented · [V] fix verified**.

## 1. Authentication

| Control | Evidence | Class | Result |
|---|---|---|---|
| Password hashing (scrypt `salt$key`, `lib/cms/password.ts`) | suite asserts no hash ever returned | S,T | PASS |
| Login response uniformity (no account enumeration) | wrong password vs unknown account → identical generic 401 | T | PASS |
| Brute-force limits | 5 failures/15 min per account, 30 per IP; 429 + Retry-After; attempts stored HMAC-hashed | T | PASS |
| Session cookie | HttpOnly, SameSite=Lax, path /, 8 h, signed `{sub,sid,exp}` + server-side row | T | PASS |
| Session revocation | logout revokes server-side; old cookie refused (401) | T | PASS |
| Expired/forged/tampered tokens | expired row, expired token, forged signature, tampered payload all refused | T | PASS |
| Admin disable/delete propagation | disabled admin: sessions stop immediately, sign-in refused | T | PASS |
| RBAC enforcement | anonymous 401; wrong-permission 403; read-only cannot update; permission change applies next request | T | PASS |
| Signup endpoint | disabled, always 404 (historic plaintext hole removed) | S,T | PASS |

## 2. Session & CSRF

| Control | Evidence | Class | Result |
|---|---|---|---|
| Origin/CSRF on every mutating admin route | centralised in `authorizeAdmin` (auth.ts:224); cross-site and Origin-less mutations refused 403 | S,T | PASS |
| Public form origin checks | leads, event registration, login, logout | S,T | PASS |
| Cookie flags | HttpOnly + SameSite=Lax; `Secure` is added when the site URL is HTTPS (next.config/site headers; HTTPS host pending — INF-003) | S,T | PASS (with documented HTTPS dependency) |
| SameSite-alone reliance | none — Origin checks are enforced server-side per mutation | S | PASS |

## 3. Authorization / RBAC / BOLA

| Control | Evidence | Class | Result |
|---|---|---|---|
| Every admin API checks permission server-side | per-route `authorizeAdmin(request, {mutating, permission})`; frontend restrictions are not the only control | S,T | PASS |
| IDOR/BOLA probes | invalid/foreign IDs on leads, pages, media return 404/403; unknown component/field/malformed JSON rejected; stale saves 409 | T | PASS |
| Privilege escalation | role changes take effect next request; users cannot self-assign roles (no self-service role API; roles managed in DB) | S,T | PASS |
| Draft preview | requires admin session; anonymous refused (303/307/308) | T | PASS |

## 4. Injection & dangerous content

| Control | Evidence | Class | Result |
|---|---|---|---|
| SQL injection | Drizzle parameterised queries + `query(text, values)`; no string-built SQL found in route handlers | S | PASS |
| Stored XSS in CMS content | HTML/script injection in content is escaped on the public page (suite) | T | PASS |
| URL scheme filtering | `javascript:`, `data:`, `vbscript:`, protocol-relative, http links to API/admin/build paths and traversal rejected for link/image/video/website fields | T | PASS |
| `dangerouslySetInnerHTML` usage | confined to sanitised rich-text rendering paths; uploads sanitized at ingest | S | PASS (reviewed) |
| Uploaded SVG | sanitized at upload (svgo pipeline) + served with `sandbox` CSP (`next.config.ts:108-111`) | S,T | PASS |

## 5. File upload security

| Control | Evidence | Class | Result |
|---|---|---|---|
| Type validation | magic-byte sniffing only (JPEG/PNG/GIF/WEBP/AVIF; PDF header+trailer; SVG sanitized); client filename/extension never trusted | S,T | PASS |
| Filename sanitization | server-generated UUIDs; original names stripped of path separators/control chars, ≤255 chars | S | PASS |
| Size caps | 10 MB images, declared Content-Length required, multipart +256 KB | T | PASS |
| Path traversal | `LOCAL_KEY` regex + resolved-path prefix check (`lib/cms/storage.ts:16,59`) | S | PASS |
| Private originals | stored outside the public folder (`storage/cms-private/`, mode 0600, never served) or S3 `cms-private/` prefix | S | PASS |
| Upload authorization | `cms.media.write` required; anonymous/missing-permission rejected | T | PASS |
| Production fail-closed | without S3 config, production uploads fail with generic 500 — never falls back to local disk | T (reproduced on :3300) | PASS (by design) |

## 6. Security headers & CSP

`test:security-headers` (against the production build): **6/6 PASS**
- site-wide CSP (explicit allow-lists incl. YouTube), X-Frame-Options SAMEORIGIN, nosniff,
  Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy (camera/mic/geo/payment/usb off)
- admin pages/APIs: X-Frame-Options DENY + `frame-ancestors 'none'` + same-origin referrer
- uploads: nosniff + immutable cache; SVG additionally sandboxed
- no `X-Powered-By` (`poweredByHeader: false`)
- HSTS sent only when the public site URL is HTTPS (INF-003: only verifiable on the real host)
- browser-level CSP-violation checks passed at 390 px and 1440 px including YouTube embeds
  (TEST-006's intermittent third-party frame message did not reproduce in this audit's run)

## 7. Rate limiting & abuse

| Control | Evidence | Class | Result |
|---|---|---|---|
| Login throttling (account + IP) | 429 after limits, audited | T | PASS |
| Lead spam | 20/h/IP, idempotency keys, oversized bodies rejected | T | PASS |
| Event registration spam | 10/h/IP, honeypot field, body cap 10 KB | T | PASS |
| Oversized/malformed bodies | rejected with generic 400s across builder/media/form APIs | T | PASS |
| Concurrent edit races | same-version saves: exactly one winner (409 for stale) | T | PASS |

## 8. Secrets exposure

- Tracked files: only `.env.example` (placeholders). `.env`, `.env.local`, `.env.test` are
  git-ignored (verified via `git ls-files`).
- Secret-pattern scan over `app/ lib/ components/ scripts/ tools/`: only documentation
  examples (`admin-01@example.invalid`, `Str0ng-Passphrase!` in the OpenAPI example object) and
  runtime-generated test passwords. No real credentials in source. [S]
- Logs: suites assert no test password reaches server logs. [T]
- No secret values reproduced anywhere in this report.

## 9. Dependency security (read-only)

`npm audit --read-only`: **11 moderate** advisories, all in the `typescript-eslint` toolchain
(dev-only lint infrastructure; not shipped to the browser or the server runtime). No runtime
dependency vulnerabilities reported. No packages upgraded during the audit (per authorization
rules). Assessments: not exploitable in this application.

## 10. Findings summary

| ID | Severity | Finding | Status |
|---|---|---|---|
| SEC-1 (INF-002) | **Deployment blocker** | Production media storage requires S3 configuration; unverified bucket policy for `cms-private/` originals | Owner prerequisite; fail-closed verified |
| SEC-2 (INF-003) | P2 | HSTS/HTTPS only verifiable on the real host | Owner prerequisite |
| SEC-3 (CFG-001) | P2 | Production secrets checklist exists as a template; no values documented (good), but production env provisioning unverified | Owner prerequisite |
| SEC-4 (APP-009) | P3 | 21 ESLint type-safety errors (`no-explicit-any` etc.) in the blog/internal-link module — reviewed; no exploitable path found | OPEN (code-quality debt) |
| SEC-5 | P4 | `lib/auth.ts` legacy visitor auth (30-day HMAC cookie, file-based users) is present but unwired — no route imports it | RECOMMEND removal (dead code) |
| SEC-6 | P4 | `cms_audit_logs.action` and `cms_blog_posts.country_id` have no index (APP-006) — performance, not security | OPEN (owner approval for schema change) |

## 11. Untested attack classes (honest gaps)

- No DoS/flood testing (out of scope by authorization rules; rate limits verified functionally).
- No SSRF testing against third-party infrastructure (the app performs no server-side fetching
  of user-supplied URLs; YouTube metadata is not fetched server-side — reviewed [S]).
- No real-device testing (mobile results are emulated Chromium; APP-010 physical-device
  behaviour remains owner-verified).
- Physical pen-testing, TLS configuration scanning, and production WAF/network controls: not
  applicable locally.

**Overall: no exploitable vulnerability was reproduced in this audit. All executed attack
simulations were prevented; the security posture is strong, with deployment-side prerequisites
(S3 private-bucket policy, HTTPS/HSTS, secrets provisioning) owned by the operator.**
