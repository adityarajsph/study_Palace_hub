-- Database Role Setup for StudyPalaceHub
--
-- Purpose: Create least-privilege database roles for development and testing.
--
-- Roles:
-- - studypalace_owner: Owns application schema and objects (non-interactive)
-- - studypalace_migrator: Executes Drizzle migrations (for deployment/CI only)
-- - studypalace_app: Runtime application access (SELECT/INSERT/UPDATE/DELETE only)
--
-- USAGE:
-- psql -d studypalace -f scripts/setup-db-roles.sql
--
-- VERIFY:
-- psql -d studypalace -c "SELECT rolname, usesuper, usecreatedb FROM pg_roles WHERE rolname LIKE 'studypalace_%' ORDER BY rolname;"

-- ============================================================================
-- STEP 1: Create the three roles
-- ============================================================================

-- Owner role: owns all schema objects, no login
CREATE ROLE studypalace_owner
  NOCREATEDB
  NOCREATEROLE
  NOINHERIT
  NOLOGIN
  NOSUPERUSER;

-- Migrator role: executes migrations (use only for deployment), no login by default
CREATE ROLE studypalace_migrator
  NOCREATEDB
  NOCREATEROLE
  INHERIT
  NOLOGIN
  NOSUPERUSER;

-- Application runtime role: connects and performs normal operations, can login
CREATE ROLE studypalace_app
  NOCREATEDB
  NOCREATEROLE
  INHERIT
  LOGIN
  NOSUPERUSER;

-- ============================================================================
-- STEP 2: Set up schema ownership (must be done after schema is created)
-- ============================================================================

-- Mark studypalace_owner as the owner of the public schema
-- This is typically done during initial schema creation.
-- If the schema already exists, alter it:
-- ALTER SCHEMA public OWNER TO studypalace_owner;

-- ============================================================================
-- STEP 3: Grant migrator privileges
-- ============================================================================

-- Migrator needs broad ALTER/CREATE/DROP for schema changes during migrations
GRANT ALL PRIVILEGES ON SCHEMA public TO studypalace_migrator;

-- Future tables (default privileges)
ALTER DEFAULT PRIVILEGES FOR ROLE studypalace_owner IN SCHEMA public
  GRANT ALL ON TABLES TO studypalace_migrator;

ALTER DEFAULT PRIVILEGES FOR ROLE studypalace_owner IN SCHEMA public
  GRANT ALL ON SEQUENCES TO studypalace_migrator;

ALTER DEFAULT PRIVILEGES FOR ROLE studypalace_owner IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO studypalace_migrator;

-- Existing tables (if any)
GRANT ALL ON ALL TABLES IN SCHEMA public TO studypalace_migrator;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO studypalace_migrator;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO studypalace_migrator;

-- ============================================================================
-- STEP 4: Grant application privileges
-- ============================================================================

-- Application role can read, write, delete data but NOT alter schema
GRANT USAGE ON SCHEMA public TO studypalace_app;

-- Existing tables
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO studypalace_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO studypalace_app;

-- Future tables (default privileges)
ALTER DEFAULT PRIVILEGES FOR ROLE studypalace_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO studypalace_app;

ALTER DEFAULT PRIVILEGES FOR ROLE studypalace_owner IN SCHEMA public
  GRANT USAGE ON SEQUENCES TO studypalace_app;

-- ============================================================================
-- STEP 5: Configure password for application role (if using password auth)
-- ============================================================================

-- UNCOMMENT and replace with a secure password:
-- ALTER ROLE studypalace_app WITH PASSWORD '<SECURE_PASSWORD_HERE>';

-- For peer authentication (local development), password is optional.
-- For remote connections, use a strong password or certificate-based auth.

-- ============================================================================
-- STEP 6: Connection string format
-- ============================================================================

-- After roles are created, update your environment:
--
-- For development (peer auth):
--   DATABASE_URL="postgresql://studypalace_app@localhost:5432/studypalace"
--
-- For development (password auth):
--   DATABASE_URL="postgresql://studypalace_app:PASSWORD@localhost:5432/studypalace"
--
-- For migrations (CI/deployment):
--   MIGRATION_DATABASE_URL="postgresql://studypalace_migrator:PASSWORD@host:5432/studypalace"
--
-- For testing:
--   TEST_DATABASE_URL="postgresql://studypalace_app:PASSWORD@localhost:5432/studypalace_test"

-- ============================================================================
-- STEP 7: Verification
-- ============================================================================

-- Run these queries to verify the setup:

-- List all roles:
-- SELECT rolname, usesuper, usecreatedb, usecanlogin FROM pg_roles
--   WHERE rolname LIKE 'studypalace_%' OR rolname = 'postgres'
--   ORDER BY rolname;

-- Check schema ownership:
-- SELECT nspname, pg_get_userbyid(nspowner) as owner FROM pg_namespace
--   WHERE nspname = 'public';

-- Check table privileges for application role:
-- SELECT tablename, grantee, string_agg(privilege_type, ', ') as privileges
-- FROM information_schema.role_table_grants
-- WHERE table_schema = 'public' AND grantee = 'studypalace_app'
-- GROUP BY tablename, grantee;

-- ============================================================================
-- NOTES
-- ============================================================================

-- For the development database (studypalace):
-- - The `postgres` superuser should remain available for emergency recovery only
-- - All normal applications connections should use `studypalace_app`
-- - Migrations should use `studypalace_migrator` or be executed by an administrator
--
-- For production:
-- - Use separate credentials for each role
-- - Store passwords in a secure secret manager (not .env files)
-- - Use TLS for all database connections
-- - Apply network firewall rules to restrict database access
-- - Do NOT use superuser for application runtime
-- - Consider certificate-based authentication instead of passwords
-- - Implement database activity logging and monitoring
