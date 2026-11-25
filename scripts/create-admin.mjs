// Create (or reset the password of) a CMS admin.
//   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-password' npm run admin:create
// Needs DATABASE_URL (loaded from .env.local by the npm script) and the
// admin_users table (run `npm run db:generate` then `npm run db:migrate` first).
import { randomBytes, scrypt } from "node:crypto";
import postgres from "postgres";

// keep these parameters identical to lib/cms/password.ts
const KEY_LENGTH = 64;
const PARAMS = { N: 16384, r: 8, p: 1 };

function hashPassword(password) {
  const salt = randomBytes(16);
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, PARAMS, (error, key) =>
      error ? reject(error) : resolve(`scrypt$${salt.toString("base64")}$${key.toString("base64")}`),
    );
  });
}

const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? "";
const url = process.env.DATABASE_URL;

if (!url) fail("DATABASE_URL is not set (put it in .env.local).");
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail("Set ADMIN_EMAIL to a valid email address.");
if (password.length < 10) fail("ADMIN_PASSWORD must be at least 10 characters.");

function fail(message) {
  console.error(`create-admin: ${message}`);
  process.exit(1);
}

const sql = postgres(url, { max: 1 });
try {
  const passwordHash = await hashPassword(password);
  await sql.begin(async (tx) => {
    const [admin] = await tx`
      insert into admin_users (email, password_hash)
      values (${email}, ${passwordHash})
      on conflict (email) do update
        set password_hash = excluded.password_hash, updated_at = now()
      returning id
    `;
    await tx`
      insert into admin_user_roles (user_id, role_id)
      select ${admin.id}, id from admin_roles where name = 'content_admin'
      on conflict (user_id, role_id) do nothing
    `;
  });
  console.log(`Admin ready: ${email}`);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
} finally {
  await sql.end();
}
