import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { neonAuthBase } from "@/lib/auth/provider";

export async function GET() {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://kept.bpulse.dev";
  return NextResponse.redirect(new URL("/login", baseUrl));
}

export async function POST() {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("kept_session")?.value;
    cookieStore.delete("kept_session");

    // Best-effort server-side session invalidation for Neon Auth. Skipped
    // entirely unless Neon is the selected provider, so mock mode never
    // contacts an external auth service.
    const base = neonAuthBase();
    if (sessionCookie && base) {
      try {
        await fetch(`${base}/signout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session: sessionCookie }),
        });
      } catch {
        // Ignore revocation failures — cookie deletion is sufficient
      }
    }

    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://kept.bpulse.dev";
    return NextResponse.redirect(new URL("/login", baseUrl), 303);
  } catch {
    return NextResponse.json({ error: "Sign out failed" }, { status: 500 });
  }
}
