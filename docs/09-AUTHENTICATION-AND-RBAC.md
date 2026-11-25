# AUTHENTICATION AND RBAC

[Documentation index](README.md) ? Source audit: 2026-11-21

Passwords use salted scrypt (N=16384, r=8, p=1, 64-byte key). sp_admin_session contains an HMAC-signed admin id, session id and expiry. Eight-hour sessions also require an unrevoked database row and active account. Reopening the dashboard during a valid session is expected. Mutations check Origin host, then session and permission. Forwarded headers require a trusted proxy. Login limits are five account failures and thirty IP failures per fifteen minutes. Logout revokes the session. UI visibility is not authorization.

Canonical detail/source: [lib/cms/auth.ts](../lib/cms/auth.ts).

```mermaid
flowchart LR
 Login --> Scrypt --> Session[Database session]
 Session --> Cookie[Signed cookie]
 Cookie --> Verify[Signature and database validation]
 Verify --> Dashboard
 User --> UserRoles --> Roles --> RolePermissions --> Permissions --> Action
```
