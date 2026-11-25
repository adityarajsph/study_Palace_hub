// Starts the isolated test server: Next.js dev mode on port 3200, connected ONLY to the test
// database, with its own build directory (.next-test) and tsconfig (tsconfig.test.json) so it
// never shares the development server's cache or edits project files.   npm run test:server
import { spawn } from "node:child_process";
import fs from "node:fs";
import { testDatabaseUrl, testServerUrl } from "./lib/test-safety.mjs";

const databaseUrl = testDatabaseUrl({ ...process.env, DATABASE_URL: undefined });
const base = new URL(testServerUrl());
// Next.js rewrites next-env.d.ts to point at the running server's build directory; keep the
// development version so type checks and the dev server are unaffected.
const nextEnv = fs.existsSync("next-env.d.ts") ? fs.readFileSync("next-env.d.ts", "utf8") : null;
const restoreNextEnv = () => {
  if (nextEnv !== null && fs.readFileSync("next-env.d.ts", "utf8") !== nextEnv) fs.writeFileSync("next-env.d.ts", nextEnv);
};
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", base.port || "3200"], {
  stdio: ["inherit", "pipe", "inherit"],
  env: {
    ...process.env,
    // Process env wins over .env.local, so the app reads the test database.
    DATABASE_URL: databaseUrl,
    // A second isolated server (another CMS_TEST_URL port) needs its own build directory.
    NEXT_DIST_DIR: process.env.TEST_NEXT_DIST_DIR || ".next-test",
    NEXT_PUBLIC_SITE_URL: base.origin,
    CMS_STORAGE_DRIVER: "local",
  },
});
child.stdout.on("data", (chunk) => {
  process.stdout.write(chunk);
  if (/Ready in/.test(String(chunk))) setTimeout(restoreNextEnv, 2000);
});
const watcher = setInterval(restoreNextEnv, 5000);
const stop = (signal) => { clearInterval(watcher); restoreNextEnv(); child.kill(signal); };
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(signal));
child.on("exit", (code) => { clearInterval(watcher); restoreNextEnv(); process.exit(code ?? 0); });
