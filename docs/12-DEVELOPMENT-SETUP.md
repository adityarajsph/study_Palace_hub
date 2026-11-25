# DEVELOPMENT SETUP

[Documentation index](README.md) ? Source audit: 2026-11-21

Use npm ci with the lockfile and a Node version satisfying the installed Next package and repository Node flags. Compose specifies PostgreSQL 17. Prepare private .env.local settings for a new local database; run npm run db:migrate against that intended target (blank install). To start with the current website content and uploaded images instead, restore db-seed/studypalace-content.sql into an empty database and skip db:migrate, as described in db-seed/README.md. Do not generate migrations for routine onboarding. npm run admin:create uses ADMIN_EMAIL and ADMIN_PASSWORD, resets an existing matching password and grants the existing content_admin role. Run npm run dev; production uses npm run build then npm run start. Tests use npm run test:db:setup and npm run test:server with the isolated environment. None of these database setup operations was executed here.

Canonical detail/source: [package.json](../package.json).
