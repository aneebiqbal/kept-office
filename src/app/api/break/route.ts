import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";

export async function POST() {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const active = await container.repositories.breakSessions.getActiveByPerson(authUser.person.id);
      if (active) {
        return NextResponse.json({ error: "Break already in progress" }, { status: 409 });
      }
      const breakSession = await container.repositories.breakSessions.create({
        orgId,
        personId: authUser.person.id,
        startedAt: new Date(),
      });
      return NextResponse.json({ breakSession }, { status: 201 });
    } catch (error) {
      console.error("[BreakAPI] POST failed:", error instanceof Error ? error.message : String(error));
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to start break" },
        { status: 500 },
      );
    }
  });
}

export async function PUT() {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const active = await container.repositories.breakSessions.getActiveByPerson(authUser.person.id);
      if (!active) {
        return NextResponse.json({ error: "No active break" }, { status: 404 });
      }
      const breakSession = await container.repositories.breakSessions.endBreak(active.id);
      return NextResponse.json({ breakSession });
    } catch (error) {
      console.error("[BreakAPI] PUT failed:", error instanceof Error ? error.message : String(error));
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to end break" },
        { status: 500 },
      );
    }
  });
}

export async function GET() {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    const active = await container.repositories.breakSessions.getActiveByPerson(authUser.person.id);
    return NextResponse.json({ activeBreak: active });
  });
}
