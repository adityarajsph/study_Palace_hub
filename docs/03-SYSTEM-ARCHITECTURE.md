# SYSTEM ARCHITECTURE

[Documentation index](README.md) ? Source audit: 2026-11-21

Server pages load published content. Browser editors submit to authorized route handlers, which validate input and delegate to transactional services. Database and storage credentials stay server-side. Media uses local development storage or production S3. Internal schedulers publish scheduled content and process email notifications.

Canonical detail/source: [architecture.md](../architecture.md).

```mermaid
flowchart LR
  Visitor --> Pages[Public pages]
  Pages --> Readers[Published readers]
  Readers --> DB[(PostgreSQL)]
  Admin --> Auth[Session and RBAC]
  Auth --> Editors[CMS editors]
  Editors --> API[Validated API]
  API --> DB
  API --> Media[Local or S3 storage]
  Cron --> Worker[Notification worker]
  Worker --> DB
  Worker --> SMTP
```
