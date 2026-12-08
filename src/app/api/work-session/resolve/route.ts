import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const body = await request.json();
      const { sessionId, note } = body;

      if (!sessionId) {
        return NextResponse.json({ error: "Session ID is required" }, { status: 400 });
      }

      const { repositories } = container;

      const targetSession = await repositories.workSessions.getById(sessionId);

      if (!targetSession || targetSession.orgId !== orgId) {
        return NextResponse.json({ error: "Session not found" }, { status: 404 });
      }

      const isOwner = targetSession.personId === authUser.person.id;
      const isAdmin = can(authUser.person, "organization:manage");

      if (!isOwner && !isAdmin) {
        return NextResponse.json({ error: "You can only resolve your own work sessions" }, { status: 403 });
      }

      if (targetSession.checkedOutAt) {
        return NextResponse.json({ error: "Session is already closed" }, { status: 409 });
      }

      const now = new Date();
      await repositories.workSessions.markResolved(targetSession.id, now, note ?? null);

      await repositories.events.create({
        orgId,
        projectId: null,
        taskId: null,
        actorId: authUser.person.id,
        eventType: "WORKDAY_ADMIN_RESOLVED",
        payload: {
          sessionId: targetSession.id,
          resolvedDate: targetSession.workDate,
          note: note ?? null,
        },
      });

      return NextResponse.json({ success: true, message: "Previous day resolved" });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to resolve session" },
        { status: 500 },
      );
    }
  });
}
