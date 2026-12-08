import { NextResponse } from "next/server";
import { captureNeonSessionCookie } from "@/lib/auth/neon-session-cookie";
import { provisionPerson } from "@/infrastructure/auth/neon/provision-person";
import { neonAuthBase } from "@/lib/auth/provider";

const SESSION_COOKIE_NAME = "kept_session";

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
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

    const res = await fetch(`${base}/sign-in/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: request.headers.get("origin") ?? "http://localhost:3000",
      },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      const errorData: { error?: string; message?: string } = await res
        .json()
        .catch(() => ({}));

      console.error(
        "Neon Auth signin failed:",
        res.status,
        JSON.stringify(errorData),
      );
      return NextResponse.json(
        { error: errorData.error ?? errorData.message ?? "Sign in failed" },
        { status: res.status === 429 ? 429 : 401 },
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

    const person = await provisionPerson({
      id: user.id,
      email: user.email,
      name: user.name,
    });
    if (!person.active)
      return NextResponse.json(
        { error: "This account is inactive" },
        { status: 403 },
      );
    const hasOrg = !!person.orgId;
    const role = person.role;

    const response = new NextResponse(
      JSON.stringify({
        success: true,
        hasOrg,
        role,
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
      `${SESSION_COOKIE_NAME}=${sessionData}; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=Lax; Partitioned`,
    );

    return response;
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Authentication failed",
      },
      { status: 500 },
    );
  }
}
