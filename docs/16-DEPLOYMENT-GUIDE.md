# DEPLOYMENT GUIDE

[Documentation index](README.md) ? Source audit: 2026-11-21

Build with npm run build and serve with npm run start on a compatible Node host. Production requires PostgreSQL and persistent S3 media. Owner prerequisites include DNS/HTTPS, sanitized proxy headers, private secrets, least-privilege database roles, reviewed migrations, private-original bucket policy, SMTP, authenticated schedulers, monitoring and tested recovery. Stage first; retain the prior artifact and check schema compatibility before rollback. No deployment was performed.

Canonical detail/source: [KNOWN_ISSUES.md](../KNOWN_ISSUES.md)

The production template referenced by historical documents is absent from this checkout; treat it as a missing input..
