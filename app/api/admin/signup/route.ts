import { NextResponse } from "next/server";

/**
 * Disabled. This endpoint used to let anyone insert a row into `users` with a
 * PLAINTEXT password and no authentication. Admin accounts are now created from
 * the server with `npm run admin:create` (see .env.example). Public visitor
 * accounts live in /api/auth/* (lib/auth.ts).
 */
export async function POST() {
  return NextResponse.json({ error: { message: "Not found" } }, { status: 404 });
}
