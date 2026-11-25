// Verifies the test-isolation guards in scripts/lib/test-safety.mjs.   npm run test:safety
import assert from "node:assert/strict";
import { assertTestAdmins, openTestDatabase, testDatabaseUrl, testServerUrl } from "./lib/test-safety.mjs";

let passed = 0;
const refuses = (name, fn) => { assert.throws(fn, undefined, name); passed += 1; console.log("PASS refuses", name); };
const app = "postgres://user:secret@localhost:5432/studypalace";
const test = "postgres://user:secret@localhost:5432/studypalace_test";

refuses("a missing TEST_DATABASE_URL", () => testDatabaseUrl({}, [app]));
refuses("the application database", () => testDatabaseUrl({ TEST_DATABASE_URL: app }, [app]));
refuses("a database name without _test", () => testDatabaseUrl({ TEST_DATABASE_URL: "postgres://u:p@localhost:5432/studypalace_copy" }, [app]));
refuses("a remote database host", () => testDatabaseUrl({ TEST_DATABASE_URL: "postgres://u:p@db.example.com:5432/studypalace_test" }, [app]));
refuses("a *_test URL equal to the configured app database", () => testDatabaseUrl({ TEST_DATABASE_URL: test }, [test]));
refuses("DATABASE_URL pointing at a different database", () => testDatabaseUrl({ TEST_DATABASE_URL: test, DATABASE_URL: app }, [app]));
refuses("a non-local test server", () => testServerUrl({ CMS_TEST_URL: "https://studypalacehub.com" }));
refuses("deleting a real admin during cleanup", () => assertTestAdmins([{ id: "1", email: "admin@studypalace.com" }]));
refuses("deleting a disabled seed admin during cleanup", () => assertTestAdmins([{ id: "1", email: "seed-1@seed.invalid" }]));
assert.equal(testDatabaseUrl({ TEST_DATABASE_URL: test }, [app]), test); passed += 1;
assert.equal(testServerUrl({}), "http://localhost:3200", "default test server is not the development server"); passed += 1;

if (process.env.TEST_DATABASE_URL) {
  // Live check: a second concurrent run must wait for the first one's lock (no interleaving).
  const first = await openTestDatabase({ max: 1 });
  await assert.rejects(openTestDatabase({ max: 1, waitMs: 1500 }), /Timed out waiting for the test database lock/);
  await first.release();
  const second = await openTestDatabase({ max: 1, waitMs: 5000 });
  await second.release();
  passed += 1;
  console.log("PASS parallel runs are serialized by the test database lock");
}
console.log(JSON.stringify({ passed, failed: 0 }, null, 2));
