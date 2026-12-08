import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell/app-shell";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { getWorkDate } from "@/lib/dates";
import { buildInboxItems } from "@/application/inbox-service";
import type { UserRole } from "@/components/app-shell/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);

  if (!authUser) redirect("/login?error=session_expired");
  const userName = authUser.person.name;
  const orgName = authUser.organization.name;
  const role = authUser.person.role as UserRole;

  let todayBadge = 0;
  let inboxBadge = 0;
  let checkedIn = false;
  let dayClosed = false;

  if (authUser) {
    const orgId = authUser.organization.id;
    const rawCookie = sessionCookie ?? null;

    try {
      const result = await withContainer(() => rawCookie, orgId, async (container) => {
        const { repositories } = container;

        const workDate = getWorkDate(authUser.organization.timezone);

        // Independent reads run concurrently; the dependent task-state and
        // update lookups wait only for the assignee list.
        const [inboxItems, userTasks, session] = await Promise.all([
          buildInboxItems(
            repositories,
            authUser.person,
            orgId,
            authUser.organization.timezone,
          ),
          repositories.tasks.getByAssignee(authUser.person.id),
          repositories.workSessions.getByPersonAndDate(authUser.person.id, workDate),
        ]);

        const taskIds = userTasks.map((t) => t.id);
        const [taskStates, todayUpdates] = await Promise.all([
          repositories.tasks.getStatesByTaskIds(taskIds),
          repositories.taskUpdates.getByTaskIdsAndDate(taskIds, workDate),
        ]);
        const updatedTaskIds = new Set(todayUpdates.map((u) => u.taskId));

        const badge = userTasks.filter((t) => {
          const status = taskStates.get(t.id)?.status ?? "active";
          if (status !== "active" && status !== "blocked") return false;
          if (!t.requiresDailyUpdate) return false;
          if (t.plannedWeek && t.plannedWeek > workDate) return false;
          return !updatedTaskIds.has(t.id);
        }).length;

        return {
          inboxBadge: inboxItems.length,
          todayBadge: badge,
          checkedIn: !!session && !session.checkedOutAt,
          dayClosed: !!session?.dayClosedAt,
        };
      });
      todayBadge = result.todayBadge;
      inboxBadge = result.inboxBadge;
      checkedIn = result.checkedIn;
      dayClosed = result.dayClosed;
    } catch {
      todayBadge = 0;
      inboxBadge = 0;
    }
  }

  return (
    <AppShell
      userName={userName}
      orgName={orgName}
      currentUserId={authUser?.person.id ?? ""}
      role={role}
      todayBadge={todayBadge}
      inboxBadge={inboxBadge}
      checkedIn={checkedIn}
      dayClosed={dayClosed}
    >
      {children}
    </AppShell>
  );
}
