// Portable least-privilege permission provisioning for the StudyPalaceHub runtime role.
//
// Works on local PostgreSQL and on a Neon database (use the DIRECT, non-pooled connection string).
// It never creates login roles or passwords and never changes ownership. It only:
//   - verifies the runtime role is not superuser, CREATEDB, CREATEROLE, BYPASSRLS, or an object owner;
//   - (apply mode) grants CONNECT, schema USAGE, SELECT/INSERT/UPDATE/DELETE on tables, and USAGE on sequences,
//     and revokes CREATE on schema public plus TRUNCATE/REFERENCES/TRIGGER on tables;
//   - (verify mode, the default) checks every table and sequence privilege and reports the migration owners.
//
// Environment (all explicit; nothing is inferred from the account name):
//   PROVISION_DATABASE_URL     DIRECT connection of an owner/administrator role (never the runtime role).
//   PROVISION_EXPECT_DATABASE  The database name that URL must point to. Mismatch = refuse.
//   PROVISION_APP_ROLE         Runtime role name. Default: studypalace_app.
//   PROVISION_OWNER_ROLE       Optional. Role that owns future tables; sets ALTER DEFAULT PRIVILEGES for it (apply mode).
//   PROVISION_MODE             "verify" (default, read-only) or "apply" (one transaction, idempotent).
//
// Usage:
//   node --env-file=.env scripts/provision-db-permissions.mjs            # verify only
//   PROVISION_MODE=apply node --env-file=.env scripts/provision-db-permissions.mjs
import postgres from "postgres";

const IDENT = /^[a-z_][a-z0-9_]{0,62}$/;
const SYSTEM_DBS = new Set(["postgres", "template0", "template1"]);
const DANGEROUS_MEMBERSHIPS = ["pg_execute_server_program", "pg_write_server_files", "pg_read_server_files", "pg_signal_backend", "pg_read_all_data", "pg_write_all_data"];
const quote = (identifier) => `"${identifier.replaceAll('"', '""')}"`;

function refuse(message) {
  console.error(`REFUSED: ${message}`);
  process.exit(2);
}

const url = process.env.PROVISION_DATABASE_URL;
const expectDatabase = process.env.PROVISION_EXPECT_DATABASE;
const appRole = process.env.PROVISION_APP_ROLE || "studypalace_app";
const ownerRole = process.env.PROVISION_OWNER_ROLE || "";
const mode = (process.env.PROVISION_MODE || "verify").toLowerCase();

if (!url) refuse("PROVISION_DATABASE_URL is not set");
if (!expectDatabase) refuse("PROVISION_EXPECT_DATABASE is not set (an explicit destination is required)");
if (!["verify", "apply"].includes(mode)) refuse(`PROVISION_MODE must be "verify" or "apply", got "${mode}"`);
if (!IDENT.test(appRole)) refuse("PROVISION_APP_ROLE must be a lowercase SQL identifier");
if (ownerRole && !IDENT.test(ownerRole)) refuse("PROVISION_OWNER_ROLE must be a lowercase SQL identifier");

let parsed;
try { parsed = new URL(url); } catch { refuse("PROVISION_DATABASE_URL is not a valid URL"); }
const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
if (databaseName !== expectDatabase) refuse(`destination mismatch: URL database "${databaseName}" is not PROVISION_EXPECT_DATABASE "${expectDatabase}"`);
if (!IDENT.test(databaseName) || SYSTEM_DBS.has(databaseName)) refuse(`refusing database "${databaseName}"`);
if (/-pooler\./i.test(parsed.hostname)) refuse("pooled host detected; provisioning needs the DIRECT (non-pooled) connection string");

const sql = postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 15 });
const report = { database: databaseName, role: appRole, mode, generatedAt: new Date().toISOString(), checks: [], failures: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok, detail }); if (!ok) report.failures.push(name); };

try {
  const [{ current_user: me, version }] = await sql`select current_user, version()`;
  report.connectedAs = me;
  report.serverVersion = version.split(" on ")[0];
  if (me === appRole) refuse("PROVISION_DATABASE_URL connects as the runtime role; use an owner/administrator connection");

  const [role] = await sql`select rolname, rolsuper, rolcreatedb, rolcreaterole, rolbypassrls, rolreplication from pg_roles where rolname = ${appRole}`;
  if (!role) refuse(`role "${appRole}" does not exist; create it with an administrator before provisioning`);
  check("role is not superuser", !role.rolsuper);
  check("role has no CREATEDB", !role.rolcreatedb);
  check("role has no CREATEROLE", !role.rolcreaterole);
  check("role has no BYPASSRLS", !role.rolbypassrls);
  check("role has no REPLICATION", !role.rolreplication);

  const memberships = await sql`select r.rolname from pg_auth_members m join pg_roles r on r.oid = m.roleid join pg_roles u on u.oid = m.member where u.rolname = ${appRole}`;
  const dangerous = memberships.map((m) => m.rolname).filter((name) => DANGEROUS_MEMBERSHIPS.includes(name));
  check("role is not a member of server-level privileged roles", dangerous.length === 0, { memberships: memberships.map((m) => m.rolname), dangerous });

  if (mode === "apply") {
    await sql.begin(async (tx) => {
      await tx.unsafe(`GRANT CONNECT ON DATABASE ${quote(databaseName)} TO ${quote(appRole)}`);
      await tx.unsafe(`REVOKE CREATE ON SCHEMA public FROM ${quote(appRole)}`);
      await tx.unsafe(`GRANT USAGE ON SCHEMA public TO ${quote(appRole)}`);
      await tx.unsafe(`REVOKE ALL ON SCHEMA drizzle FROM ${quote(appRole)}`);
      await tx.unsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${quote(appRole)}`);
      await tx.unsafe(`REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM ${quote(appRole)}`);
      await tx.unsafe(`GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${quote(appRole)}`);
      if (ownerRole) {
        await tx.unsafe(`ALTER DEFAULT PRIVILEGES FOR ROLE ${quote(ownerRole)} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${quote(appRole)}`);
        await tx.unsafe(`ALTER DEFAULT PRIVILEGES FOR ROLE ${quote(ownerRole)} IN SCHEMA public GRANT USAGE ON SEQUENCES TO ${quote(appRole)}`);
      }
    });
    report.applied = true;
  }

  // Verification (read-only, runs in both modes).
  await sql`BEGIN READ ONLY`;
  try {
    const [owned] = await sql`select count(*)::int n from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_roles r on r.oid = c.relowner where r.rolname = ${appRole} and n.nspname not in ('pg_catalog','information_schema','pg_toast')`;
    check("role owns no relations", owned.n === 0, { ownedRelations: owned.n });
    const [schemaOwned] = await sql`select count(*)::int n from pg_namespace n join pg_roles r on r.oid = n.nspowner where r.rolname = ${appRole}`;
    check("role owns no schemas", schemaOwned.n === 0);

    const [db] = await sql`select has_database_privilege(${appRole}, current_database(), 'CONNECT') as connect, has_database_privilege(${appRole}, current_database(), 'CREATE') as create`;
    check("role can CONNECT to the database", db.connect === true);
    check("role has no CREATE on the database", db.create === false);

    const [schema] = await sql`select has_schema_privilege(${appRole}, 'public', 'USAGE') as usage, has_schema_privilege(${appRole}, 'public', 'CREATE') as create`;
    check("role has USAGE on schema public", schema.usage === true);
    check("role has no CREATE on schema public", schema.create === false);

    const tables = await sql`select c.oid::regclass::text as name, pg_get_userbyid(c.relowner) as owner,
        has_table_privilege(${appRole}, c.oid, 'SELECT') as sel, has_table_privilege(${appRole}, c.oid, 'INSERT') as ins,
        has_table_privilege(${appRole}, c.oid, 'UPDATE') as upd, has_table_privilege(${appRole}, c.oid, 'DELETE') as del,
        has_table_privilege(${appRole}, c.oid, 'TRUNCATE') as trn, has_table_privilege(${appRole}, c.oid, 'REFERENCES') as ref,
        has_table_privilege(${appRole}, c.oid, 'TRIGGER') as trg
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','p') order by 1`;
    const badTables = tables.filter((t) => !(t.sel && t.ins && t.upd && t.del) || t.trn || t.ref || t.trg).map((t) => t.name);
    check("every public table has exactly SELECT/INSERT/UPDATE/DELETE", tables.length > 0 && badTables.length === 0, { tableCount: tables.length, badTables });

    const sequences = await sql`select c.oid::regclass::text as name, has_sequence_privilege(${appRole}, c.oid, 'USAGE') as usage, has_sequence_privilege(${appRole}, c.oid, 'UPDATE') as upd
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'S' order by 1`;
    const badSequences = sequences.filter((s) => !s.usage || s.upd).map((s) => s.name);
    check("every public sequence has USAGE and no UPDATE", badSequences.length === 0, { sequenceCount: sequences.length, badSequences });

    const [ledger] = await sql`select has_schema_privilege(${appRole}, 'drizzle', 'USAGE') as usage`;
    check("role cannot use the drizzle migration schema", ledger.usage === false);

    report.migrationOwners = [...new Set(tables.map((t) => t.owner))].sort();
    report.tableCount = tables.length;
    report.sequenceCount = sequences.length;
    report.note = "Migration/owner roles are reported, not modified. Run migrations as the owner listed above.";
  } finally {
    await sql`ROLLBACK`;
  }
} catch (error) {
  report.error = String(error.message || error).split(/\r?\n/)[0];
  report.failures.push("exception");
} finally {
  await sql.end({ timeout: 5 });
}

console.log(JSON.stringify(report, null, 2));
process.exitCode = report.failures.length === 0 && !report.error ? 0 : 1;
