import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { getWorkDate } from "@/lib/dates";

export async function POST(_request: Request) {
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

      const result = await applicationService.closeDay(
        authUser.person.id,
        orgId,
        authUser.organization.timezone,
      );

      if (!result.ok) {
        const status = await applicationService.checkDayCloseEligibility(
          authUser.person.id,
          orgId,
          authUser.organization.timezone,
        );
        return NextResponse.json({
          success: false,
          message: result.error,
          missing: status.missingUpdates,
        });
      }

      const session = await repositories.workSessions.getByPersonAndDate(authUser.person.id, workDate);
      if (session && !session.dayClosedAt) {
        await repositories.workSessions.markDayClosed(session.id, new Date());
      }

      await repositories.events.create({
        orgId,
        projectId: null,
        taskId: null,
        actorId: authUser.person.id,
        eventType: "WORKDAY_CLOSED",
        payload: { workDate },
      });

      return NextResponse.json({ success: true, message: "Day closed. You can now check out." });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to close day" },
        { status: 500 },
      );
    }
  });
}
