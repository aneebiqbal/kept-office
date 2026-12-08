import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site-url";
import { neonAuthBase } from "@/lib/auth/provider";

export async function POST(request: Request) {
  try {
    const { email } = await request.json();

    if (!email?.trim()) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const base = neonAuthBase();
    if (!base) {
      // Mock/dev mode: no provider to call. Keep the anti-enumeration success
      // response so mock mode never contacts an external auth provider.
      return NextResponse.json({
        success: true,
        message: "If an account exists, a reset link has been sent.",
      });
    }

    const res = await fetch(`${base}/request-password-reset`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Origin": request.headers.get("origin") ?? "http://localhost:3000",
      },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        redirectTo: `${SITE_URL.replace(/\/+$/, "")}/reset-password`,
      }),
    });

    // Always return success to prevent email enumeration
    if (!res.ok) {
      const errorData: { error?: string; message?: string } = await res
        .json()
        .catch(() => ({}));

      console.error(
        "Neon Auth forgot-password failed:",
        res.status,
        JSON.stringify(errorData),
      );
      return NextResponse.json({
        success: true,
        message: "If an account exists, a reset link has been sent.",
      });
    }

    return NextResponse.json({
      success: true,
      message: "If an account exists, a reset link has been sent.",
    });
  } catch (error) {
    console.error("Neon Auth forgot-password error:", error);
    return NextResponse.json({
      success: true,
      message: "If an account exists, a reset link has been sent.",
    });
  }
}
