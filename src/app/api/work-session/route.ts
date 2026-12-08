import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { getWorkDate, isWeekday } from "@/lib/dates";
import type { WorkSessionState } from "@/infrastructure/repositories/contracts/work-session";

export async function GET() {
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
      const timezone = authUser.organization.timezone;
      const workDate = getWorkDate(timezone);
      const todayIsWeekday = isWeekday(workDate);

      let state: WorkSessionState = "not_started";
      let session = null;
      let previousUnclosed: Array<{ workDate: string; checkedInAt: string }> = [];

      try {
        const ws = await repositories.workSessions.getByPersonAndDate(authUser.person.id, workDate);
        if (ws) {
          if (ws.checkedOutAt) state = "checked_out";
          else if (ws.dayClosedAt) state = "day_closed";
          else state = "checked_in";
          session = {
            id: ws.id,
            checkedInAt: ws.checkedInAt.toISOString(),
            dayClosedAt: ws.dayClosedAt?.toISOString() ?? null,
            checkedOutAt: ws.checkedOutAt?.toISOString() ?? null,
          };
        } else if (!todayIsWeekday) {
          state = "not_started";
        }

        if (!ws || !ws.dayClosedAt) {
          const unclosed = await repositories.workSessions.getUnclosedByPerson(authUser.person.id, workDate);
          previousUnclosed = unclosed.map((s) => ({
            workDate: s.workDate,
            checkedInAt: s.checkedInAt.toISOString(),
          }));
        }
      } catch {
        state = "not_started";
      }

      return NextResponse.json({
        state,
        workDate,
        isWeekday: todayIsWeekday,
        session,
        previousUnclosed,
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to get session" },
        { status: 500 },
      );
    }
  });
}
