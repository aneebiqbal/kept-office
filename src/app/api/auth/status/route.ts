import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "kept_session";

/**
 * Lightweight session indicator for the marketing site's client-side CTAs.
 * Mirrors middleware behavior: reports cookie presence only — no session
 * validation, no user data, safe to expose publicly.
 */
export async function GET(_request: NextRequest) {
  const authed = Boolean(_request.cookies.get(SESSION_COOKIE_NAME)?.value);
  return NextResponse.json({ authed }, {
    headers: { "Cache-Control": "no-store" },
  });
}
