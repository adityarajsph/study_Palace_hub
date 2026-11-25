// Applies the project's Drizzle migrations to the isolated TEST database only (never DATABASE_URL).
//   npm run test:db:migrate
// The test database is a copy of the development database (npm run test:db:setup), so its migration
// journal matches and only migrations added since the copy are applied.
import { spawnSync } from "node:child_process";
import { openTestDatabase, testDatabaseUrl } from "./lib/test-safety.mjs";

const url = testDatabaseUrl({ ...process.env, DATABASE_URL: undefined });
// Verify the marker table and take the test-run lock so no test runs while the schema changes.
const { db, release } = await openTestDatabase();
try {
  const [{ applied }] = await db`select count(*)::int applied from drizzle.__drizzle_migrations`;
  console.log(`Test database has ${applied} applied migrations; applying any newer ones…`);
  const result = spawnSync(process.execPath, ["./node_modules/drizzle-kit/bin.cjs", "migrate"], { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
  if (result.status !== 0) process.exitCode = result.status ?? 1;
  const [{ after }] = await db`select count(*)::int after from drizzle.__drizzle_migrations`;
  console.log(`Test database now has ${after} applied migrations.`);
} finally {
  await release();
}
