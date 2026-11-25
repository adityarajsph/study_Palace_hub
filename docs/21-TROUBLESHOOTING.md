# TROUBLESHOOTING

[Documentation index](README.md) ? Source audit: 2026-11-21

For login failures check secret presence/length, session expiry, active account and database connectivity without exposing values. For 403 inspect Origin/proxy configuration and permission. For 409 reload and reconcile versions. For uploads inspect MIME/size errors and S3 policy. For YouTube distinguish blocked telemetry from player failure, then inspect referrer policy, embed URL and overlays. Preserve failed migration evidence; never reset a real database to troubleshoot. Build failures require the actual compiler error, not weakened checks.

Canonical detail/source: [TESTING_MAP.md](../TESTING_MAP.md).
