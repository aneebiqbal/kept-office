import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { getWorkDate, getWeekStart } from "@/lib/dates";
import { isManager } from "@/application/authorization";
import { TaskVisibilityService } from "@/application/task-visibility-service";
import { ExecutionSnapshotService } from "@/application/execution-snapshot-service";
import { PageContainer } from "@/components/ui/page-container";
import Link from "next/link";
import { Users, CheckCircle2, AlertCircle, Clock, Play, Shield, Minus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import type { TeamMemberInfo } from "@/domain/teams/team";
import type { TaskExecutionSnapshot, ExecutionOverview } from "@/domain/execution/execution-snapshot";
import type { AttentionItem } from "@/domain/execution/execution-state";
import { LiveRefreshWrapper } from "./live-refresh-wrapper";
import { TeamEscalationCenter } from "./team-escalation-center";

export default async function TeamOverviewPage() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  if (!isManager(authUser.person)) {
    notFound();
  }

  const orgId = authUser.organization.id;
  const timezone = authUser.organization.timezone;
  const workDate = getWorkDate(timezone);
  const weekStart = getWeekStart(timezone);

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;
    const visibility = new TaskVisibilityService(repositories);
    await visibility.activateDue(orgId, timezone);

    const teams = await repositories.teams.getByOrgId(orgId);

    // Find the team(s) this person leads
    const ledTeams = teams.filter((t) => t.leadId === authUser.person.id);
    const allTeamMemberIds = new Set<string>();
    const teamMembersMap = new Map<string, TeamMemberInfo[]>();

    for (const team of ledTeams) {
      const members = await repositories.teamMembers.getMembersWithInfo(team.id);
      teamMembersMap.set(team.id, members);
      members.forEach((m) => allTeamMemberIds.add(m.personId));
    }

    // If team lead has no team assigned, show empty
    if (ledTeams.length === 0) {
      return (
        <PageContainer>
          <EmptyState
            icon={Users}
            title="No team assigned"
            description="You are not assigned as lead of any team. An admin needs to assign you to a team."
          />
        </PageContainer>
      );
    }

    // Get task summaries for team members only
    const summaries = await visibility.getPersonSummaries(orgId, weekStart, workDate, { includeInactive: false });
    const teamSummaries = summaries.filter((s) => allTeamMemberIds.has(s.personId));

    // Get today's work sessions
    let todaySessions: Array<{ personId: string; checkedInAt: Date; dayClosedAt: Date | null; checkedOutAt: Date | null }> = [];
    try {
      todaySessions = await repositories.workSessions.getByOrgAndDate(orgId, workDate);
    } catch {
      // ignore
    }
    const checkedInIds = new Set(
      todaySessions.filter((s) => s.checkedInAt && !s.checkedOutAt).map((s) => s.personId),
    );
    const dayClosedIds = new Set(
      todaySessions.filter((s) => s.dayClosedAt).map((s) => s.personId),
    );

    const allTasks = await repositories.tasks.getByOrgId(orgId);
    const openBlockers = await repositories.blockers.getOpenByOrg(orgId);

    // Fetch execution snapshots scoped to team members (best-effort)
    let executionSnapshots: TaskExecutionSnapshot[] = [];
    let executionOverview: ExecutionOverview | null = null;
    let attentionItems: AttentionItem[] = [];

    try {
      const executionService = new ExecutionSnapshotService(repositories);
      executionSnapshots = await executionService.getOrgExecutionSnapshots(orgId, timezone, {
        teamPersonIds: Array.from(allTeamMemberIds),
      });
      executionOverview = executionService.buildOverview(executionSnapshots);
      attentionItems = executionService.buildAttentionItems(executionSnapshots, new Date(), workDate);
    } catch {
      // Graceful fallback if migration hasn't run
      executionSnapshots = [];
      executionOverview = null;
      attentionItems = [];
    }

    // Build team member execution rows
    const memberExecutionMap = new Map<string, TaskExecutionSnapshot[]>();
    for (const snap of executionSnapshots) {
      const existing = memberExecutionMap.get(snap.assigneeId) ?? [];
      existing.push(snap);
      memberExecutionMap.set(snap.assigneeId, existing);
    }

    const teamData = ledTeams.map((team) => {
      const members = teamMembersMap.get(team.id) ?? [];
      return {
        team,
        members: members.map((member) => {
          const summary = teamSummaries.find((s) => s.personId === member.personId);
          const personTasks = allTasks.filter((t) => t.assignedTo === member.personId);
          const personBlockers = openBlockers.filter((b) => personTasks.some((t) => t.id === b.taskId));

          const memberSnaps = memberExecutionMap.get(member.personId) ?? [];
      const memberAttention = attentionItems.filter((a) => a.personId === member.personId);
      const movingCount = memberSnaps.filter(
        (s) => s.executionState === "IN_PROGRESS" || s.executionState === "STARTED",
      ).length;
      const blockedCount = memberSnaps.filter((s) => s.executionState === "BLOCKED").length;
      const inQACount = memberSnaps.filter((s) => s.executionState === "IN_QA" || s.executionState === "SUBMITTED").length;
      const lastActivity = memberSnaps
        .filter((s) => s.lastActivityAt)
        .sort((a, b) => (b.lastActivityAt ?? "").localeCompare(a.lastActivityAt ?? ""))[0];

      return {
            ...member,
            weekTasks: summary?.weekTaskCount ?? 0,
            completed: summary?.weekCompletedCount ?? 0,
            blocked: summary?.weekBlockedCount ?? 0,
            pendingToday: summary?.pendingTodayCount ?? 0,
            checkedIn: checkedInIds.has(member.personId),
            dayClosed: dayClosedIds.has(member.personId),
            blockerDescriptions: personBlockers.map((b) => b.description),
            movingCount,
            blockedCount,
            inQACount,
            overdueCount: memberSnaps.filter((s) => s.isOverdue).length,
            attentionCount: memberAttention.length,
            lastActivityAt: lastActivity?.lastActivityAt ?? null,
            currentFocus: movingCount > 0
              ? memberSnaps.find((s) => s.executionState === "IN_PROGRESS" || s.executionState === "STARTED")?.title ?? null
              : memberSnaps[0]?.title ?? null,
          };
        }),
      };
    });

    const totalWeekTasks = teamSummaries.reduce((sum, s) => sum + s.weekTaskCount, 0);
    const totalMembers = teamData.reduce((sum, t) => sum + t.members.length, 0);

    return (
      <PageContainer>
        <LiveRefreshWrapper>
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-text">My Team</h1>
            <p className="mt-1 text-sm text-text-muted">{totalMembers} members · {totalWeekTasks} tasks this week</p>
          </div>
          <div className="flex gap-2">
            <Link href="/weekly-plan">
              <Button variant="secondary" icon={<Clock className="h-3.5 w-3.5" />}>Weekly Plan</Button>
            </Link>
            <Link href="/overview">
              <Button variant="secondary" icon={<Users className="h-3.5 w-3.5" />}>Full Overview</Button>
            </Link>
          </div>
        </div>

        {/* Execution Summary */}
        {executionOverview && (
          <div className="mb-6 rounded-xl border border-border-subtle bg-surface p-5">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-text-faint">Team Execution</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              <div className="rounded-lg bg-surface-muted px-3 py-2">
                <p className="text-lg font-semibold text-text">{executionOverview.totalActive}</p>
                <p className="text-xs text-text-muted">Active</p>
              </div>
              <div className="rounded-lg bg-surface-muted px-3 py-2">
                <p className="text-lg font-semibold text-info">{executionOverview.moving}</p>
                <p className="text-xs text-text-muted">Moving</p>
              </div>
              <div className="rounded-lg bg-surface-muted px-3 py-2">
                <p className="text-lg font-semibold text-danger">{executionOverview.blocked}</p>
                <p className="text-xs text-text-muted">Blocked</p>
              </div>
              <div className="rounded-lg bg-surface-muted px-3 py-2">
                <p className="text-lg font-semibold text-primary">{executionOverview.inQA}</p>
                <p className="text-xs text-text-muted">In QA</p>
              </div>
              {executionOverview.stale > 0 && (
                <div className="rounded-lg bg-warning-bg px-3 py-2">
                  <p className="text-lg font-semibold text-warning">{executionOverview.stale}</p>
                  <p className="text-xs text-text-muted">Need update</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Needs Attention */}
        {attentionItems.length > 0 && (
          <div className="mb-6">
            <h2 className="mb-3 text-sm font-medium text-text-faint uppercase tracking-wider">
              Needs Attention ({attentionItems.length})
            </h2>
            <Card className="divide-y divide-border-subtle p-0">
              {attentionItems.slice(0, 8).map((item) => (
                <Link
                  key={`${item.reason}-${item.taskId}`}
                  href={`/tasks/${item.taskId}`}
                  className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-muted"
                >
                  <AlertCircle className="h-4 w-4 flex-shrink-0 text-warning" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-text">{item.taskTitle}</p>
                    <p className="text-xs text-text-muted">{item.personName} · {item.projectName}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium text-warning">{item.label}</p>
                    <p className="text-xs text-text-faint">{item.detail}</p>
                  </div>
                </Link>
              ))}
            </Card>
          </div>
        )}

        {/* Teams */}
        {teamData.map(({ team, members }) => (
          <div key={team.id} className="mb-6">
            <h2 className="mb-3 text-sm font-medium text-text-faint uppercase tracking-wider">{team.name}</h2>
            {members.length === 0 ? (
              <EmptyState icon={Users} title="No members" description="Add members to this team from Settings → Teams." />
            ) : (
              <Card className="divide-y divide-border-subtle p-0">
                {members.map((member) => (
                  <Link
                    key={member.personId}
                    href={`/people/${member.personId}`}
                    className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-surface-muted"
                  >
                    <Avatar name={member.personName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-text">{member.personName}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        {member.dayClosed ? (
                          <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Closed</Badge>
                        ) : member.checkedIn ? (
                          <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>In</Badge>
                        ) : (
                          <Badge tone="neutral">Not in</Badge>
                        )}
                        {member.movingCount > 0 && (
                          <Badge tone="info" icon={<Play className="h-3 w-3" />}>{member.movingCount} moving</Badge>
                        )}
                        {member.blockedCount > 0 && (
                          <Badge tone="danger" icon={<Minus className="h-3 w-3" />}>{member.blockedCount} blocked</Badge>
                        )}
                        {member.inQACount > 0 && (
                          <Badge tone="primary" icon={<Shield className="h-3 w-3" />}>{member.inQACount} QA</Badge>
                        )}
                        {member.attentionCount > 0 && (
                          <Badge tone="warning" icon={<AlertCircle className="h-3 w-3" />}>{member.attentionCount} attention</Badge>
                        )}
                      </div>
                      {member.currentFocus && (
                        <p className="mt-1 truncate text-xs text-text-faint">
                          Current: <span className="text-text-muted">{member.currentFocus}</span>
                        </p>
                      )}
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-xs text-text-muted">
                        {member.lastActivityAt
                          ? `${Math.round((Date.now() - new Date(member.lastActivityAt).getTime()) / 60000)}m ago`
                          : "No activity"}
                      </p>
                    </div>
                  </Link>
                ))}
              </Card>
            )}
          </div>
        ))}
        {/* Escalation Command Center */}
        <div className="mb-6">
          <h2 className="mb-3 text-sm font-medium text-text-faint uppercase tracking-wider">Escalation Center</h2>
          <TeamEscalationCenter orgId={orgId} />
        </div>
        </LiveRefreshWrapper>
      </PageContainer>
    );
  });
}
