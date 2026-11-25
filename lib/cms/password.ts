import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/**
 * Salted scrypt password hashing (Node built-in, no extra dependency).
 * Stored format: `scrypt$<salt base64>$<key base64>`.
 * scripts/create-admin.mjs uses the same parameters - keep them in sync.
 */
const KEY_LENGTH = 64;
const PARAMS = { N: 16384, r: 8, p: 1 } as const;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, PARAMS, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltB64, keyB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const actual = await derive(password, Buffer.from(saltB64, "base64"));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Burn the same CPU as a real check so "unknown email" is not faster than "wrong password". */
export async function fakeVerify(password: string): Promise<void> {
  await derive(password, Buffer.alloc(16));
}
