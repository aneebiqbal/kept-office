import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { getWorkDate } from "@/lib/dates";

export async function POST() {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { repositories } = container;

      const workDate = getWorkDate(authUser.organization.timezone);
      const now = new Date();

      const existing = await repositories.workSessions.getByPersonAndDate(authUser.person.id, workDate);
      if (existing) {
        return NextResponse.json({
          success: true,
          workDate,
          checkedInAt: existing.checkedInAt.toISOString(),
          alreadyCheckedIn: true,
        });
      }

      const session = await repositories.workSessions.create({
        orgId,
        personId: authUser.person.id,
        workDate,
        checkedInAt: now,
      });

      await repositories.events.create({
        orgId,
        projectId: null,
        taskId: null,
        actorId: authUser.person.id,
        eventType: "WORKDAY_CHECKED_IN",
        payload: { sessionId: session.id },
      });

      return NextResponse.json({
        success: true,
        workDate,
        checkedInAt: session.checkedInAt.toISOString(),
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to check in" },
        { status: 500 },
      );
    }
  });
}
