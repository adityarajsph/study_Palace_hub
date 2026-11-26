// Applies the project's Drizzle migrations to the isolated TEST database only (never DATABASE_URL).
//   npm run test:db:migrate
// Requires TEST_MIGRATOR_DATABASE_URL: a separate DDL-capable credential for the SAME *_test database as
// TEST_DATABASE_URL. The application role (TEST_DATABASE_URL) cannot read the migration ledger or run DDL,
// so it is used only for the marker check and the test-run lock. Connection strings are never printed.
// The test database is a copy of the development database (npm run test:db:setup), so its migration
// journal matches and only migrations added since the copy are applied.
import { spawnSync } from "node:child_process";
import postgres from "postgres";
import { openTestDatabase, testDatabaseUrl } from "./lib/test-safety.mjs";

const migratorValue = process.env.TEST_MIGRATOR_DATABASE_URL;
if (!migratorValue) {
  console.error("TEST_MIGRATOR_DATABASE_URL is not set. Set it in the environment (not in .env.test) to a migrator credential for the local *_test database.");
  process.exit(1);
}
// Same guards as the app connection: localhost, name ends with _test, not the application database.
const migratorUrl = testDatabaseUrl({ TEST_DATABASE_URL: migratorValue, DATABASE_URL: undefined });
const identity = (value) => {
  const u = new URL(value);
  return `${u.hostname}:${u.port || "5432"}${u.pathname}`;
};
const appUrl = testDatabaseUrl({ ...process.env, DATABASE_URL: undefined });
if (identity(migratorUrl) !== identity(appUrl)) {
  console.error("TEST_MIGRATOR_DATABASE_URL must point at the same database as TEST_DATABASE_URL. Refusing to run.");
  process.exit(1);
}

// Verify the marker table and take the test-run lock so no test runs while the schema changes.
const { release } = await openTestDatabase();
const migrator = postgres(migratorUrl, { max: 1, prepare: false, onnotice: () => {} });
try {
  const [{ applied }] = await migrator`select count(*)::int applied from drizzle.__drizzle_migrations`;
  console.log(`Test database has ${applied} applied migrations; applying any newer ones…`);
  const result = spawnSync(process.execPath, ["./node_modules/drizzle-kit/bin.cjs", "migrate"], { stdio: "inherit", env: { ...process.env, DATABASE_URL: migratorUrl } });
  if (result.status !== 0) process.exitCode = result.status ?? 1;
  const [{ after }] = await migrator`select count(*)::int after from drizzle.__drizzle_migrations`;
  console.log(`Test database now has ${after} applied migrations.`);
} finally {
  await migrator.end();
  await release();
}
