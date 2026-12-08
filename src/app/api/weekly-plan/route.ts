import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { WeeklyPlanService } from "@/application/weekly-plan-service";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { canManageWeeklyPlan } from "@/application/authorization";
import { getWeekStart } from "@/lib/dates";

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
      if (!canManageWeeklyPlan(authUser.person)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const body = await request.json();
      const { action, weekStart } = body;
      const timezone = authUser.organization.timezone;

      const { repositories } = container;
      const planService = new WeeklyPlanService(repositories, { useTransactions: true });

      const targetWeek = typeof weekStart === "string" && /^\d{4}-\d{2}-\d{2}$/.test(weekStart)
        ? weekStart
        : getWeekStart(timezone);

      switch (action) {
        case "publish": {
          const result = await planService.publishWeek(orgId, targetWeek, authUser.person.id, timezone);
          if (!result.ok) {
            return NextResponse.json({ error: result.error }, { status: 400 });
          }
          return NextResponse.json(result.value);
        }
        case "duplicate_last_week": {
          const result = await planService.duplicateLastWeek(orgId, targetWeek, authUser.person.id);
          if (!result.ok) {
            return NextResponse.json({ error: result.error }, { status: 400 });
          }
          return NextResponse.json(result.value);
        }
        case "ensure": {
          const plan = await planService.ensurePlan(orgId, targetWeek, authUser.person.id);
          return NextResponse.json({ plan });
        }
        default:
          return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
      }
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Weekly plan action failed" },
        { status: 500 },
      );
    }
  });
}
