# Security Remediation Guide

**Date:** 2026-11-16  
**Scope:** Address HIGH-severity findings from security audit (SEC-01, SEC-02)

## Executive Summary

This guide provides step-by-step instructions for:
1. Rotating exposed database and session credentials (SEC-01)
2. Implementing least-privilege PostgreSQL roles (SEC-02)
3. Verifying the remediation

**⚠️ IMPORTANT:** Do not share credentials in chat or logs. Use secure out-of-band channels for actual password changes.

---

## Part 1: Understanding the Exposure

### What was exposed
- `DATABASE_URL` (database connection string with password)
- `CMS_SESSION_SECRET` (session signing key)

### Exposure scope
- Values appeared in an audit tool output during security testing
- No evidence of exposure in Git history (`.git` not present in workspace)
- No evidence of exposure in built client bundles
- `.env` files are git-ignored (proper configuration)

### Risk assessment
- **IF** the audit transcript was accessed by unauthorized parties, credentials could be used to:
  - Connect to the local PostgreSQL database
  - Forge administrator session cookies
- **Otherwise**, exposure is contained to this audit environment

---

## Part 2: Credential Rotation Procedure

### Step 1: Rotate PostgreSQL Password

**Background:** The `postgres` superuser account is used for local development and should be rotated.

**Procedure:**
1. Connect to PostgreSQL as the `postgres` superuser (locally)
2. Execute: `ALTER USER postgres WITH PASSWORD 'NEW_SECURE_PASSWORD';`
3. Update `.env` file with new connection string
4. Update `.env.local` file with new connection string
5. Update `.env.test` file with new connection string
6. Test connection: `psql -U postgres -d studypalace -c "SELECT 1;"`

**Important:**
- Do NOT put the password in chat or version control
- Use a 32+ character random password, e.g.:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
  ```
- Store the password securely (password manager or company secret store)

### Step 2: Rotate CMS_SESSION_SECRET

**Background:** This key is used to sign administrator session cookies. When changed, all existing sessions become invalid.

**Expected behavior:**
- All logged-in administrators will be logged out automatically
- Their browsers will redirect to login on the next page visit
- They can log in again with their regular credentials

**Procedure:**
1. Generate a new secret: 
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
2. Update `.env`: `CMS_SESSION_SECRET=<NEW_SECRET>`
3. Update `.env.local`: `CMS_SESSION_SECRET=<NEW_SECRET>` (overrides .env)
4. Update `.env.test`: `CMS_SESSION_SECRET=<DIFFERENT_NEW_SECRET>` (separate test secret)
5. Restart the development server
6. Test: Try logging in; old session cookies should be rejected

**Important:**
- Do NOT reuse the old secret
- Do NOT put secrets in chat or documentation
- The old secret should be considered compromised

### Step 3: Verify Rotation Success

**For PostgreSQL:**
```bash
# Test old credentials - should FAIL
psql -U postgres -h localhost -d studypalace -w 2>&1 | grep -q "password authentication failed" && echo "OLD PASSWORD REJECTED ✓" || echo "ERROR: OLD PASSWORD STILL WORKS"

# Test new credentials - should SUCCEED
npm run dev # Should start without errors
```

**For Session Secret:**
```bash
# Start the app
npm run dev

# Go to http://localhost:3000/admin/login
# If you were previously logged in:
#   - You should be logged out automatically
#   - Old cookies should be rejected
# Log in with your credentials - should SUCCEED
```

---

## Part 3: Implementing Least-Privilege Database Roles

### Why this matters
- Current setup uses PostgreSQL superuser for application runtime (high risk)
- Production should use restricted roles with minimal required privileges
- Separates concerns: owner, migrator, application runtime

### Step 1: Create Database Roles

**Prerequisites:**
- PostgreSQL client access as superuser (`postgres`)
- Script: `scripts/setup-db-roles.sql`

**Procedure:**
```bash
# Apply role creation script to development database
psql -U postgres -d studypalace -f scripts/setup-db-roles.sql

# Apply to test database
psql -U postgres -d studypalace_test -f scripts/setup-db-roles.sql
```

**Verification:**
```bash
psql -U postgres -d studypalace -c "
  SELECT rolname, usesuper, usecreatedb, usecanlogin 
  FROM pg_roles 
  WHERE rolname LIKE 'studypalace_%' 
  ORDER BY rolname
;"
```

Expected output:
```
        rolname        | usesuper | usecreatedb | usecanlogin
-----------------------+----------+-------------+-------------
 studypalace_app       | f        | f           | t
 studypalace_migrator  | f        | f           | f
 studypalace_owner     | f        | f           | f
(3 rows)
```

### Step 2: Update Environment Files

Edit `.env` and `.env.local` to use `studypalace_app` role:

```env
# Before:
DATABASE_URL=postgres://postgres:password@localhost:5432/studypalace

# After (peer auth):
DATABASE_URL=postgres://studypalace_app@localhost:5432/studypalace

# Or with password:
DATABASE_URL=postgres://studypalace_app:password@localhost:5432/studypalace
```

**For local peer authentication:**
- If connecting locally as the same system user, password is not needed
- This is the recommended approach for development

**For password authentication:**
- Assign a password to `studypalace_app` role (separate from `postgres` password)
- Store in password manager, not in code

### Step 3: Test Application Functionality

```bash
# Restart development server
npm run dev

# Test CMS operations
# - Create a university
# - Edit a country
# - Create a blog post
# - Upload a media file

# All should work normally with the restricted role

# Test that normal operations don't require superuser privileges
# - If you see "permission denied" errors, the role setup needs adjustment
```

### Step 4: Verify Role Restrictions

**This test verifies that `studypalace_app` cannot modify the schema:**

```bash
# Connect as the restricted app role
psql -U studypalace_app -d studypalace

# Try to drop a critical table - should FAIL
postgres=# DROP TABLE admin_sessions;
# Expected: ERROR: permission denied for schema public

# Try a normal query - should SUCCEED
postgres=# SELECT COUNT(*) FROM admin_sessions;
# Expected: count
```

---

## Part 4: Handling Old Sessions After Secret Rotation

### Expected user experience
1. User is logged in with the old CMS_SESSION_SECRET
2. Administrator rotates the secret and restarts the server
3. User visits any admin page
4. The session cookie verification fails (HMAC signature no longer matches)
5. User is automatically logged out (cookie is cleared)
6. User sees the login screen
7. User logs in again with their credentials
8. A new session is created with the new secret
9. User continues normally

### Why this is safe
- **Server-side sessions:** Every session is validated against `admin_sessions` table
- **Cookie invalidation:** When signature fails, cookie is immediately cleared
- **No mixed states:** A session is either valid or invalid; there's no "partial" state
- **Automatic logout:** No administrator data is exposed during the transition

### If administrators report issues
- Ensure browser cookies were cleared
- Check that CMS_SESSION_SECRET was actually updated in `.env` and server restarted
- Look for "CMS_SESSION_SECRET must contain at least 32 characters" in server logs
- Verify the secret is exactly the same in `.env` and `.env.local`

---

## Part 5: Production Deployment Checklist

Before deploying to production, ensure:

- [ ] Database credentials are rotated from development values
- [ ] Database uses a separate restricted role (not superuser)
- [ ] Database connections use TLS/SSL (not plain TCP)
- [ ] CMS_SESSION_SECRET is a unique 32+ character random value
- [ ] Credentials are stored in the production secret manager (not `.env` files)
- [ ] Network firewall restricts database access to application servers only
- [ ] PostgreSQL password authentication or certificate-based auth is enabled
- [ ] Backup procedures are tested and documented
- [ ] Recovery drill has been performed on a separate database
- [ ] HTTPS is enabled on the production domain
- [ ] Security headers are verified on the live site

---

## Part 6: Verification Checklist

After completing all steps, verify:

| Check | Status | Notes |
|---|---|---|
| Old PostgreSQL password no longer works | [ ] | Testing authentication rejection |
| New PostgreSQL password works | [ ] | npm run dev succeeds |
| Old CMS_SESSION_SECRET is invalid | [ ] | Old sessions rejected |
| New CMS_SESSION_SECRET works | [ ] | New login succeeds |
| studypalace_app role created | [ ] | SELECT from pg_roles |
| studypalace_app role is not superuser | [ ] | usesuper=f |
| Application functions normally | [ ] | CMS operations work |
| TypeScript compilation succeeds | [ ] | npx tsc --noEmit |
| Tests pass | [ ] | npm run test:auth succeeds |
| Dependency graph is current | [ ] | npm run graph:check OK |

---

## Part 7: Rollback Procedure

If serious issues occur after credential rotation:

1. **Revert to old credentials:**
   ```bash
   git checkout .env .env.local  # Restore from last commit
   npm run dev  # Restart with old credentials
   ```

2. **Restore old session secret:**
   - Administrators using old cookies will need to log in again
   - No data is lost; only sessions are invalidated

3. **Keep roles created:**
   - The new database roles remain in place
   - They don't harm anything; just aren't used until you update `.env` again

4. **Debug and retry:**
   - Check error logs for permission issues
   - Adjust role grants if needed
   - Re-run verification steps

---

## Support and Questions

If you encounter issues:
1. Check the server logs: `npm run dev`
2. Verify PostgreSQL connectivity: `psql -d studypalace -c "SELECT 1"`
3. Check that all files were updated consistently
4. Review the remediation report: `work/security-remediation-report.md`

For security concerns, contact the security team directly (never share credentials in messages).

---

## Timeline for Completion

- **Immediately:** Review this guide and the audit report
- **Within 24 hours:** Rotate credentials and test locally
- **Within 1 week:** Implement database roles and verify
- **Before production deployment:** Complete production configuration from Part 5
- **Ongoing:** Document any special cases or environment-specific steps

---

## References

- Audit Report: `work/security-audit-report.md`
- Remediation Checklist: `work/security-remediation-checklist.md`
- Role Setup Script: `scripts/setup-db-roles.sql`
- Environment Example: `.env.example`
