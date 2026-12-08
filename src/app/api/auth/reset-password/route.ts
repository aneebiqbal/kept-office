import { NextResponse } from "next/server";
import { neonAuthBase } from "@/lib/auth/provider";

export async function POST(request: Request) {
  try {
    const { token, newPassword } = await request.json();

    if (!token?.trim() || !newPassword) {
      return NextResponse.json(
        { error: "Token and new password are required" },
        { status: 400 },
      );
    }

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 },
      );
    }

    const base = neonAuthBase();
    if (!base) {
      return NextResponse.json({ error: "Auth not configured" }, { status: 503 });
    }

    const res = await fetch(`${base}/reset-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Origin": request.headers.get("origin") ?? "http://localhost:3000",
      },
      body: JSON.stringify({ newPassword, token: token.trim() }),
    });

    if (!res.ok) {
      const errorData: { error?: string; message?: string } = await res
        .json()
        .catch(() => ({}));

      console.error(
        "Neon Auth reset-password failed:",
        res.status,
        JSON.stringify(errorData),
      );

      const message =
        errorData.message ?? "This reset link is invalid or has expired.";
      return NextResponse.json(
        { error: message },
        { status: res.status === 429 ? 429 : res.status >= 500 ? 502 : 400 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Neon Auth reset-password error:", error);
    return NextResponse.json(
      { error: "Could not reset password. Please try again." },
      { status: 500 },
    );
  }
}
