# OPERATIONS AND MAINTENANCE

[Documentation index](README.md) ? Source audit: 2026-11-21

Owner procedure, not verified infrastructure: monitor scheduler failures, notification retries, application errors and DB/storage capacity. Back up database and media with encrypted restricted retention; restore into an isolated environment and record recovery evidence and RPO/RTO. Preserve durable blog deletion markers when setting audit retention. Revoke staff access on departure. Never restore over a live database as a test.

Canonical detail/source: [lib/leads/notifications.ts](../lib/leads/notifications.ts).
