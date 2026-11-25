# ERROR HANDLING AND LOGGING

[Documentation index](README.md) ? Source audit: 2026-11-21

apiError returns error.message with Cache-Control no-store. Authorization distinguishes 401 from 403. Gallery validation uses 400, absent records 404 and version/transition conflicts 409. Session database failures deny access. Video loader failure warns that coordination is unavailable. No centralized production log collector was verified. Exclude secrets, session tokens and personal lead data from logs and reports.

Canonical detail/source: [lib/cms/auth.ts](../lib/cms/auth.ts).
