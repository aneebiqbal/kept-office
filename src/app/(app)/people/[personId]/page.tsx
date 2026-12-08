import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can, isOwner } from "@/application/authorization";
import { organizationRoleLabel } from "@/domain/types";
import { getWorkDate, getWeekStart } from "@/lib/dates";
import { ArrowLeft, Shield } from "lucide-react";
import { ExecutionSnapshotService } from "@/application/execution-snapshot-service";
import type { TaskExecutionSnapshot } from "@/domain/execution/execution-snapshot";
import { Avatar } from "@/components/ui/avatar";
import { PageContainer } from "@/components/ui/page-container";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/dates";
import { PersonAssignButton } from "./person-assign-button";
import { PersonRoleControl } from "./person-role-control";

export default async function PersonDetailPage({
  params,
}: {
  params: Promise<{ personId: string }>;
}) {
  const { personId } = await params;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) notFound();

  const orgId = authUser.organization.id;

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;

    const person = await repositories.people.getById(personId);
    if (!person) notFound();

    if (!person.orgId) notFound();

    const org = await repositories.organizations.getById(person.orgId);
    const tz = org?.timezone ?? "UTC";
    const weekStart = getWeekStart(tz);

    await repositories.tasks.activateDueForAssignee(personId, weekStart);
    const tasks = await repositories.tasks.getByAssignee(personId);

    // Batch fetch all states, projects, and blockers
    const taskStates = await repositories.tasks.getStatesByTaskIds(tasks.map((t) => t.id));
    const projectIds = [...new Set(tasks.map((t) => t.projectId))];
    const projectsMap = await repositories.projects.getByIds(projectIds);
    const allBlockers = await repositories.blockers.getOpenByOrg(person.orgId);
    const personBlockers = allBlockers.filter((b) => tasks.some((t) => t.id === b.taskId));

    const taskData = tasks.map((task) => ({
      task,
      state: taskStates.get(task.id) ?? null,
      project: projectsMap.get(task.projectId) ?? null,
    }));

    const visibleTasks = taskData.filter(
      ({ state }) => state?.status !== "cancelled",
    );

    const commitments = (await repositories.commitments.getByOwnerId(personId)).filter(
      (c) => c.status === "open",
    );

    const projectAssignments = await repositories.projectAssignments.getByPerson(personId);
    const assignmentProjectIds = [...new Set(projectAssignments.map((a) => a.projectId))];
    const assignmentProjectsMap = await repositories.projects.getByIds(assignmentProjectIds);
    const assignedProjects = projectAssignments.map((a) => ({
      role: a.role,
      project: assignmentProjectsMap.get(a.projectId) ?? null,
    }));

    const canManage = can(authUser.person, "project:assign_team");
    const canManagePeople = can(authUser.person, "people:manage");
    const canAssignOwner = isOwner(authUser.person);
    const projects = await repositories.projects.getByOrgId(person.orgId);
    const people = (await repositories.people.getByOrgId(person.orgId)).filter((p) => p.active);
    const profile = (person.communicationProfile ?? {}) as Record<string, unknown>;
    const workDate = getWorkDate(tz);
    const checkedIn = profile.lastCheckInDate === workDate;

    // Fetch execution snapshots for this person (best-effort)
    let personSnapshots: TaskExecutionSnapshot[] = [];
    try {
      const executionService = new ExecutionSnapshotService(repositories);
      personSnapshots = await executionService.getOrgExecutionSnapshots(orgId, tz, {
        teamPersonIds: [personId],
      });
    } catch {
      personSnapshots = [];
    }
    const personActive = personSnapshots.filter(
      (s) => s.canonicalStatus !== "completed" && s.canonicalStatus !== "cancelled",
    );
    const personMoving = personActive.filter((s) => s.executionState === "IN_PROGRESS" || s.executionState === "STARTED");
    const personBlocked = personActive.filter((s) => s.executionState === "BLOCKED");
    const personQA = personActive.filter((s) => s.executionState === "IN_QA" || s.executionState === "SUBMITTED");
    const personStale = personActive.filter((s) => s.isStale);
    const personLastActivity = personActive
      .filter((s) => s.lastActivityAt)
      .sort((a, b) => (b.lastActivityAt ?? "").localeCompare(a.lastActivityAt ?? ""))[0];

    return (
      <PageContainer>
        <Link href="/people" className="mb-4 inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-text">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to people
        </Link>

        <div className="mb-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar name={person.name} />
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-text md:text-3xl">{person.name}</h1>
              <p className="mt-1 text-[15px] text-text-muted">
                {organizationRoleLabel(person.role)}
                {checkedIn ? " · checked in today" : " · not checked in yet"}
              </p>
            </div>
          </div>
          {canManage && (
            <div className="flex gap-2">
              <PersonAssignButton
                personId={person.id}
                people={people.map((p) => ({ id: p.id, name: p.name, role: p.role }))}
                projects={projects.map((p) => ({ id: p.id, name: p.name, slug: p.slug }))}
              />
            </div>
          )}
        </div>

        {/* Role & Status management — same `people:manage` permission as the API */}
        {canManagePeople && (
          <div className="mb-6">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Shield className="h-3.5 w-3.5 text-text-muted" />
                  Role & Status
                </div>
              </CardHeader>
              <CardContent>
                <PersonRoleControl
                  personId={person.id}
                  currentRole={person.role}
                  isActive={person.active}
                  isLastOwner={person.role === "owner"}
                  canChangeRole={canManagePeople}
                  canAssignOwner={canAssignOwner}
                />
              </CardContent>
            </Card>
          </div>
        )}

        {/* Execution Summary */}
        {personActive.length > 0 && (
          <div className="mb-6 rounded-xl border border-border-subtle bg-surface p-5">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-text-faint">Execution</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              <div className="rounded-lg bg-surface-muted px-3 py-2">
                <p className="text-lg font-semibold text-text">{personActive.length}</p>
                <p className="text-xs text-text-muted">Active</p>
              </div>
              <div className="rounded-lg bg-surface-muted px-3 py-2">
                <p className="text-lg font-semibold text-info">{personMoving.length}</p>
                <p className="text-xs text-text-muted">Moving</p>
              </div>
              <div className="rounded-lg bg-surface-muted px-3 py-2">
                <p className="text-lg font-semibold text-danger">{personBlocked.length}</p>
                <p className="text-xs text-text-muted">Blocked</p>
              </div>
              <div className="rounded-lg bg-surface-muted px-3 py-2">
                <p className="text-lg font-semibold text-primary">{personQA.length}</p>
                <p className="text-xs text-text-muted">In QA</p>
              </div>
              {personStale.length > 0 && (
                <div className="rounded-lg bg-warning-bg px-3 py-2">
                  <p className="text-lg font-semibold text-warning">{personStale.length}</p>
                  <p className="text-xs text-text-muted">Need update</p>
                </div>
              )}
            </div>
            {personLastActivity && (
              <p className="mt-3 text-xs text-text-muted">
                Last activity: <span className="text-text-faint">{personLastActivity.lastUpdateText ?? personLastActivity.executionState.toLowerCase()}</span>
              </p>
            )}
          </div>
        )}

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]">
          <Card>
            <CardHeader>Tasks</CardHeader>
            <CardContent className="space-y-0 p-0 divide-y divide-border-subtle">
              {visibleTasks.length === 0 ? (
                <p className="p-6 text-sm text-text-muted">No tasks assigned.</p>
              ) : (
                 visibleTasks.map(({ task, state, project }) => {
                  const executionState = task.startedAt
                    ? task.submittedAt ? "submitted" : "in_progress"
                    : state?.status === "blocked" ? "blocked"
                    : state?.status === "completed" ? "completed"
                    : task.seenAt ? "seen" : "assigned";
                  return (
                    <Link key={task.id} href={`/tasks/${task.id}`} className="flex items-center justify-between gap-4 px-6 py-4 hover:bg-surface-muted">
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium text-text">{task.title}</p>
                        <p className="mt-1 truncate text-sm text-text-muted">
                          {project?.name ?? "Unknown project"}
                          {task.dueDate && ` · due ${task.dueDate}`}
                        </p>
                      </div>
                      <StatusBadge status={executionState} />
                    </Link>
                  );
                })
              )}
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>Projects</CardHeader>
              <CardContent className="space-y-0 p-0 divide-y divide-border-subtle">
                {assignedProjects.length === 0 ? (
                  <p className="p-6 text-sm text-text-muted">Not assigned to any project.</p>
                ) : (
                  assignedProjects.map(({ role, project }) =>
                    project ? (
                      <Link key={project.id} href={`/projects/${project.id}`} className="flex items-center justify-between px-6 py-3.5 hover:bg-surface-muted">
                        <span className="text-[14.5px] text-text">{project.name}</span>
                        <StatusBadge status={role === "owner" ? "active" : "planned"} />
                      </Link>
                    ) : null,
                  )
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>Open blockers</CardHeader>
              <CardContent className="space-y-0 p-0 divide-y divide-border-subtle">
                 {personBlockers.length === 0 ? (
                  <p className="p-6 text-sm text-text-muted">No open blockers.</p>
                ) : (
                  personBlockers.map((b) => (
                    <div key={b.id} className="px-6 py-4">
                      <p className="text-[15px] text-text">{b.description}</p>
                      <p className="mt-1 text-xs text-text-faint">{formatDateTime(b.openedAt, tz)}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>Open commitments</CardHeader>
              <CardContent className="space-y-0 p-0 divide-y divide-border-subtle">
                {commitments.length === 0 ? (
                  <p className="p-6 text-sm text-text-muted">No open commitments.</p>
                ) : (
                  commitments.map((c) => (
                    <div key={c.id} className="px-6 py-4">
                      <p className="text-[15px] text-text">{c.text}</p>
                      {c.dueAt && <p className="mt-1 text-xs text-text-faint">Due {formatDateTime(c.dueAt, tz)}</p>}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </PageContainer>
    );
  });
}
