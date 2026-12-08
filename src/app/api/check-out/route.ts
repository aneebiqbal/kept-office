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
      const { repositories, applicationService } = container;

      const workDate = getWorkDate(authUser.organization.timezone);

      const session = await repositories.workSessions.getByPersonAndDate(authUser.person.id, workDate);
      if (!session) {
        return NextResponse.json({ error: "No active session found. Please check in first." }, { status: 400 });
      }

      if (session.checkedOutAt) {
        return NextResponse.json({ error: "Already checked out." }, { status: 400 });
      }

      if (!session.dayClosedAt) {
        const status = await applicationService.checkDayCloseEligibility(
          authUser.person.id,
          orgId,
          authUser.organization.timezone,
        );
        if (!status.canClose) {
          return NextResponse.json({
            success: false,
            error: "Day not closed yet",
            missing: status.missingUpdates,
            message: `You must close your day before checking out. ${status.missingUpdates.length} task(s) still need updates.`,
          }, { status: 422 });
        }
      }

      const now = new Date();
      const updated = await repositories.workSessions.markCheckedOut(session.id, now);

      await repositories.events.create({
        orgId,
        projectId: null,
        taskId: null,
        actorId: authUser.person.id,
        eventType: "WORKDAY_CHECKED_OUT",
        payload: { sessionId: session.id },
      });

      return NextResponse.json({
        success: true,
        checkedOutAt: updated.checkedOutAt?.toISOString(),
        message: "Checked out successfully",
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to check out" },
        { status: 500 },
      );
    }
  });
}
