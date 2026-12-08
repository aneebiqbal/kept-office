import { NextResponse } from "next/server";
import { captureNeonSessionCookie } from "@/lib/auth/neon-session-cookie";
import { provisionPerson } from "@/infrastructure/auth/neon/provision-person";
import { neonAuthBase } from "@/lib/auth/provider";

export async function POST(request: Request) {
  try {
    const { email, password, name } = await request.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 },
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 },
      );
    }

    const base = neonAuthBase();
    if (!base) {
      return NextResponse.json(
        { error: "Auth not configured" },
        { status: 503 },
      );
    }

    const res = await fetch(`${base}/sign-up/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: request.headers.get("origin") ?? "http://localhost:3000",
      },
      body: JSON.stringify({ email, password, name }),
    });

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));

      if (res.status === 409) {
        return NextResponse.json(
          { error: "An account with this email already exists" },
          { status: 409 },
        );
      }
      return NextResponse.json(
        { error: errorData.error ?? errorData.message ?? "Sign up failed" },
        { status: 400 },
      );
    }

    const data = await res.json();
    const { token, user } = data;

    if (!token || !user) {
      return NextResponse.json(
        { error: "Invalid response from auth provider" },
        { status: 500 },
      );
    }

    await provisionPerson({
      id: user.id,
      email: user.email,
      name: name || user.name,
    });

    const response = new NextResponse(
      JSON.stringify({
        success: true,
        user: { id: user.id, email: user.email, name: user.name },
      }),
    );

    const sessionData = Buffer.from(
      JSON.stringify({
        token,
        providerCookie: captureNeonSessionCookie(res.headers),
        user: { id: user.id, email: user.email, name: user.name },
      }),
    ).toString("base64");

    response.headers.append(
      "Set-Cookie",
      `kept_session=${sessionData}; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=Lax; Partitioned`,
    );

    return response;
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sign up failed" },
      { status: 500 },
    );
  }
}
