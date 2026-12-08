import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { formatDate, getWorkDate, getWeekStart } from "@/lib/dates";
import { Users, LogIn, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TaskVisibilityService } from "@/application/task-visibility-service";
import { can } from "@/application/authorization";
import { organizationRoleLabel } from "@/domain/types";
import { ReactivateButton } from "./reactivate-button";

/**
 * `task_state.last_update_at` holds the work date (YYYY-MM-DD) of the last
 * daily update in the org timezone, so it is rendered in UTC to keep the
 * calendar day intact.
 */
function formatLastUpdate(value: string | null, timezone: string): string | null {
  if (!value) return null;
  if (value.length === 10) {
    return formatDate(new Date(`${value}T00:00:00Z`), "UTC");
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : formatDate(date, timezone);
}

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ inactive?: string }> }) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  const qaRoles = ["qa", "bd"];
  if (qaRoles.includes(authUser.person.role)) {
    notFound();
  }

  const orgId = authUser.organization.id;
  const showInactive = (await searchParams).inactive === "true";
  const canManagePeople = can(authUser.person, "people:manage");

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;

    const workDate = getWorkDate(authUser.organization.timezone);
    const weekStart = getWeekStart(authUser.organization.timezone);

    const visibility = new TaskVisibilityService(repositories);

    // Independent reads: run them concurrently. The work-session lookup keeps
    // its original error semantics (failure yields an empty list).
    const [summaries, todaySessions, openBlockers, allTasks, allPeople] = await Promise.all([
      visibility.getPersonSummaries(orgId, weekStart, workDate),
      repositories.workSessions.getByOrgAndDate(orgId, workDate).catch(() => []),
      repositories.blockers.getOpenByOrg(orgId),
      repositories.tasks.getByOrgId(orgId),
      repositories.people.getByOrgId(orgId),
    ]);

    const sessionMap = new Map(todaySessions.map((s) => [s.personId, s]));
    const summaryMap = new Map(summaries.map((s) => [s.personId, s]));
    const inactiveCount = allPeople.filter((p) => !p.active).length;

    const visiblePeople = showInactive ? allPeople : allPeople.filter((p) => p.active);

    const peopleData = visiblePeople.map((person) => {
      const summary = summaryMap.get(person.id);
      const personTasks = allTasks.filter((t) => t.assignedTo === person.id);

      const session = sessionMap.get(person.id);
      const checkedIn = !!session;
      const dayClosed = !!session?.dayClosedAt;
      const checkedOut = !!session?.checkedOutAt;

      const personBlockers = openBlockers.filter((b) => personTasks.some((t) => t.id === b.taskId));

      return {
        person,
        activeCount: summary?.focusCount ?? 0,
        blockedCount: personBlockers.length,
        pendingCount: summary?.pendingTodayCount ?? 0,
        weekTasks: summary?.weekTaskCount ?? 0,
        checkedIn,
        dayClosed,
        checkedOut,
        checkedInAt: session?.checkedInAt?.toISOString() ?? null,
        blockerDescriptions: personBlockers.map((b) => b.description),
        lastUpdate: formatLastUpdate(summary?.lastUpdateAt ?? null, authUser.organization.timezone),
      };
    });

    const sorted = peopleData.sort((a, b) => {
      // Active members stay on top; deactivated members sink to the bottom.
      if (a.person.active !== b.person.active) return a.person.active ? -1 : 1;
      if (a.blockedCount > 0 && b.blockedCount === 0) return -1;
      if (a.blockedCount === 0 && b.blockedCount > 0) return 1;
      if (a.pendingCount > 0 && b.pendingCount === 0) return -1;
      if (a.pendingCount === 0 && b.pendingCount > 0) return 1;
      if (!a.checkedIn && b.checkedIn) return -1;
      if (a.checkedIn && !b.checkedIn) return 1;
      return 0;
    });

    return (
      <PageContainer>
        <PageHeader
          title="People"
          description="Team operating status — exceptions first."
          action={
            inactiveCount > 0 ? (
              <Link href={showInactive ? "/people" : "/people?inactive=true"}>
                <Button
                  variant="secondary"
                  icon={showInactive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                >
                  {showInactive ? "Hide deactivated" : `Show deactivated (${inactiveCount})`}
                </Button>
              </Link>
            ) : null
          }
        />

        {sorted.length === 0 ? (
          <EmptyState icon={Users} title="No people yet" description="People will appear here once added to the workspace." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-left text-xs font-medium uppercase tracking-[0.14em] text-text-faint">
                  <th className="pb-3 pr-4">Person</th>
                  <th className="pb-3 pr-4">Check-in</th>
                  <th className="pb-3 pr-4">Active</th>
                  <th className="pb-3 pr-4">Planned This Week</th>
                  <th className="pb-3 pr-4">Blocked</th>
                  <th className="pb-3 pr-4">Last Update</th>
                  <th className="pb-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {sorted.map(({ person, activeCount, blockedCount, pendingCount, weekTasks, checkedIn, dayClosed, checkedOut, checkedInAt, blockerDescriptions, lastUpdate }) => (
                  <tr key={person.id} className="group">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <Avatar name={person.name} size="sm" />
                        <div>
                          <Link href={`/people/${person.id}`} className="font-medium text-text hover:underline">
                            {person.name}
                          </Link>
                          <p className="text-[11.5px] text-text-faint">{organizationRoleLabel(person.role)}</p>
                          {!person.active && (
                            <Badge tone="warning" className="mt-1">Deactivated</Badge>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      {!person.active ? (
                        <span className="text-text-faint">—</span>
                      ) : checkedOut ? (
                        <Badge tone="neutral" icon={<CheckCircle2 className="h-3 w-3" />}>Out</Badge>
                      ) : dayClosed ? (
                        <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Closed</Badge>
                      ) : checkedIn ? (
                        <Badge tone="success" icon={<LogIn className="h-3 w-3" />}>
                          {checkedInAt ? new Date(checkedInAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }) : "In"}
                        </Badge>
                      ) : (
                        <Badge tone="neutral">Not in</Badge>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {!person.active ? (
                        <span className="text-text-faint">—</span>
                      ) : activeCount > 0 ? (
                        <span className="text-text">
                          {activeCount - pendingCount}/{activeCount} updated
                        </span>
                      ) : (
                        <span className="text-text-faint">No tasks</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-text">{!person.active ? "—" : weekTasks}</td>
                    <td className="py-3 pr-4">
                      {blockedCount > 0 ? (
                        <div>
                          <span className="text-danger">{blockedCount}</span>
                          <p
                            className="mt-0.5 max-w-[16rem] truncate text-[11.5px] text-text-faint"
                            title={blockerDescriptions[0]}
                          >
                            {blockerDescriptions[0]}
                          </p>
                        </div>
                      ) : (
                        <span className="text-text-faint">—</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-text-faint">
                      {lastUpdate ?? "—"}
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        {!person.active && canManagePeople && (
                          <ReactivateButton personId={person.id} personName={person.name} />
                        )}
                        <Link href={`/people/${person.id}`}>
                          <Badge tone="neutral">View</Badge>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PageContainer>
    );
  });
}
