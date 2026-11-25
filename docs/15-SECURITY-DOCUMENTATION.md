# SECURITY DOCUMENTATION

[Documentation index](README.md) ? Source audit: 2026-11-21

Source-reviewed controls include signed database sessions, RBAC, Origin checks, Zod validation, scrypt, login rate limiting and headers. CSP allows inline scripts/styles; development also allows eval. Admin framing is denied. HSTS depends on the configured HTTPS site. Proxy trust, deployed TLS, database least privilege, storage policies and production monitoring were not verified. Development Compose credentials must not be reused in production. No secret values are reproduced in these guides.

Canonical detail/source: [next.config.ts](../next.config.ts).
