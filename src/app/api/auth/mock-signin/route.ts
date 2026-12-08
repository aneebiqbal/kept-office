import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getEnv } from "@/lib/env";
import { isMockAuthAllowed } from "@/lib/auth/provider";
import { signMockSession } from "@/lib/auth/mock-session";
import { EXTRA_MOCK_PERSONAS, SEED_MOCK_PERSONAS } from "@/mocks/auth-personas";
import { SEED_PERSON_ANEEB } from "@/mocks/seeds/seed-ids";
import { getAuthDb } from "@/infrastructure/db";
import { people } from "@/infrastructure/db/schema";

const VALID_MOCK_USERS = SEED_MOCK_PERSONAS.map((p) => p.id);

export async function POST(request: NextRequest) {
  if (getEnv().AUTH_PROVIDER !== "mock") {
    return NextResponse.json(
      { error: "Mock auth not enabled" },
      { status: 403 },
    );
  }

  if (!isMockAuthAllowed()) {
    return NextResponse.json(
      { error: "Mock auth is restricted to development environments" },
      { status: 403 },
    );
  }

  try {
    const { userId } = await request.json();

    if (
      !userId ||
      (!VALID_MOCK_USERS.includes(userId) &&
        !(
          getEnv().APP_DATA_MODE === "mock" &&
          EXTRA_MOCK_PERSONAS.some((p) => p.id === userId)
        ))
    ) {
      return NextResponse.json({ error: "Invalid user" }, { status: 400 });
    }

    if (getEnv().APP_DATA_MODE === "mock") {
      const { getContainer } = await import("@/config/container");
      const repos = getContainer().repositories;
      let person = await repos.people.getById(userId);
      if (userId === "a0000000-0000-0000-0000-000000000020") {
        // Each click starts an independent local onboarding demo, with no remote identity.
        person = await repos.people.create({
          orgId: null,
          name: "Demo New Founder",
          email: `founder-${crypto.randomUUID()}@example.test`,
          role: "developer",
        });
      }
      if (!person?.active)
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      const token = signMockSession({
        id: person.id,
        email: person.email,
        name: person.name,
      });
      if (!token)
        return NextResponse.json(
          { error: "Mock auth is not configured" },
          { status: 503 },
        );
      (await cookies()).set("kept_session", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 604800,
      });
      return NextResponse.json({
        success: true,
        role: person.role,
        personId: person.id,
        hasOrg: !!person.orgId,
      });
    }
    const db = getAuthDb();
    let rows = await db
      .select()
      .from(people)
      .where(eq(people.id, userId))
      .limit(1);
    if (rows.length === 0 && userId === SEED_PERSON_ANEEB) {
      rows = await db
        .select()
        .from(people)
        .where(eq(people.email, "aneeb@kept.app"))
        .limit(1);
    }
    if (rows.length === 0 && userId === SEED_PERSON_ANEEB) {
      rows = await db
        .select()
        .from(people)
        .where(eq(people.name, "Aneeb"))
        .limit(1);
    }
    const person = rows[0];
    if (!person) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const cookieStore = await cookies();
    const token = signMockSession({
      id: person.id,
      email: person.email,
      name: person.name,
    });
    if (!token)
      return NextResponse.json(
        { error: "Mock auth is not configured" },
        { status: 503 },
      );
    cookieStore.set("kept_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return NextResponse.json({
      success: true,
      role: person.role,
      personId: person.id,
      hasOrg: !!person.orgId,
    });
  } catch {
    return NextResponse.json({ error: "Sign in failed" }, { status: 500 });
  }
}
