import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { can } from "@/application/authorization";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { getWeekStart, formatWeekRange } from "@/lib/dates";
import { Clock, Users } from "lucide-react";
import { formatDateTime } from "@/lib/dates";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { ProjectOverviewActions } from "./overview-actions";

const DEFAULT_TIMEZONE = "Asia/Karachi";

export default async function ProjectOverviewPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);

  if (!authUser) {
    return null;
  }

  const orgId = authUser.organization.id;

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;

    const project = await repositories.projects.getById(projectId);
    if (!project) {
      return null;
    }
    if (project.orgId !== orgId) {
      notFound();
    }

    const tz = authUser.organization.timezone ?? DEFAULT_TIMEZONE;
    const weekStart = getWeekStart(tz);

    await repositories.tasks.activateDueForOrg(orgId, weekStart);

    // Independent reads after the activation write: run them concurrently.
    const [tasks, blockers, commitments, assignments, orgPeople] = await Promise.all([
      repositories.tasks.getByProjectId(projectId),
      repositories.blockers.getOpenByProject(projectId),
      repositories.commitments.getOpenByProject(projectId),
      repositories.projectAssignments.getByProject(projectId),
      repositories.people.getByOrgId(orgId),
    ]);
    const canManage = can(authUser.person, "project:edit");

    const teamPersonIds = assignments.map((a) => a.personId);
    const taskAssigneeIds = tasks.map((t) => t.assignedTo);
    const blockerPersonIds = blockers.map((b) => b.waitingOnPersonId).filter(Boolean) as string[];
    const allPersonIds = [...new Set([...teamPersonIds, ...taskAssigneeIds, ...blockerPersonIds])];

    const [peopleMap, taskStates] = await Promise.all([
      repositories.people.getByIds(allPersonIds),
      repositories.tasks.getStatesByTaskIds(tasks.map((t) => t.id)),
    ]);

    const team = assignments.map((a) => ({
      role: a.role as string,
      person: peopleMap.get(a.personId) ?? null,
    }));

    const taskData = tasks.map((task) => {
      const state = taskStates.get(task.id);
      const assignee = peopleMap.get(task.assignedTo);
      return {
        id: task.id,
        title: task.title,
        status: state?.status ?? "active",
        plannedWeek: task.plannedWeek,
        dueDate: task.dueDate,
        assigneeName: assignee?.name ?? "Unknown",
        source: task.source,
      };
    });

    const thisWeekTasks = taskData.filter((t) => t.plannedWeek === weekStart && t.status !== "cancelled");
    const activeTasks = taskData.filter((t) => t.status === "active" || t.status === "blocked");
    const weekCompleted = thisWeekTasks.filter((t) => t.status === "completed").length;
    const importedTasks = taskData.filter((t) => t.source === "import" && t.status !== "cancelled" && t.status !== "completed");

    const blockersWithPeople = blockers.map((b) => ({
      blocker: b,
      waitingOn: b.waitingOnPersonId ? (peopleMap.get(b.waitingOnPersonId) ?? null) : null,
    }));

    const people = orgPeople
      .filter((p) => p.active)
      .map((p) => ({ id: p.id, name: p.name }));

    return (
      <div className="grid gap-8 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {activeTasks.length === 0 && (
            <Card className="p-8">
              <p className="text-[16px] font-semibold text-text">No active work assigned.</p>
              <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
                Imported knowledge is safe under Knowledge. Assign the project to a team member, then create weekly tasks when you&apos;re ready.
              </p>
              {canManage && (
                <div className="mt-5">
                  <ProjectOverviewActions
                    projectId={projectId}
                    projectName={project.name}
                    people={people}
                    currentOwnerId={team.find((t) => t.role === "owner")?.person?.id ?? null}
                    currentContributorIds={team.filter((t) => t.role === "contributor").map((t) => t.person?.id ?? "").filter(Boolean)}
                  />
                </div>
              )}
            </Card>
          )}

          <Card>
            <CardHeader className="flex items-center justify-between">
              <span>This Week · {formatWeekRange(weekStart)}</span>
              <span className="text-[12px] font-normal text-text-muted">
                {weekCompleted} / {thisWeekTasks.length} completed
              </span>
            </CardHeader>
            <CardContent className="space-y-3 p-0 divide-y divide-border">
              {thisWeekTasks.length === 0 ? (
                <p className="p-6 text-sm text-text-muted">
                  No tasks planned for this week.{" "}
                  {canManage && <Link href="/weekly-plan" className="text-primary hover:underline">Plan the week</Link>}
                </p>
              ) : (
                thisWeekTasks.map((t) => (
                  <Link key={t.id} href={`/tasks/${t.id}`} className="flex items-center justify-between gap-3 px-6 py-3.5 transition-colors hover:bg-surface-muted">
                    <div className="min-w-0">
                      <p className={`text-[14px] font-medium ${t.status === "completed" ? "text-text-muted line-through" : "text-text"}`}>
                        {t.title}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-text-faint">{t.assigneeName}</p>
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-2">
                      {t.dueDate && (
                        <span className="text-[11.5px] text-text-muted">
                          Due {new Date(`${t.dueDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })}
                        </span>
                      )}
                      <StatusBadge status={t.status} />
                    </div>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>Open commitments</CardHeader>
            <CardContent className="space-y-3 p-0 divide-y divide-border">
              {commitments.length === 0 ? (
                <p className="p-6 text-sm text-text-muted">No open commitments.</p>
              ) : (
                commitments.map((c) => (
                  <div key={c.id} className="px-6 py-4">
                    <p className="text-sm text-text">{c.text}</p>
                    <div className="mt-1.5 flex items-center gap-2 text-xs text-text-muted">
                      {c.dueAt && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Due {formatDateTime(c.dueAt, tz)}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>Blockers</CardHeader>
            <CardContent className="space-y-3 p-0 divide-y divide-border">
              {blockersWithPeople.length === 0 ? (
                <p className="p-6 text-sm text-text-muted">No active blockers.</p>
              ) : (
                blockersWithPeople.map(({ blocker, waitingOn }) => (
                  <div key={blocker.id} className="px-6 py-4">
                    <p className="text-sm text-text">{blocker.description}</p>
                    {waitingOn && (
                      <p className="mt-1 text-xs text-text-muted">Waiting on {waitingOn.name}</p>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex items-center gap-2">
              <Users className="h-4 w-4 text-text-muted" />
              Team
            </CardHeader>
            <CardContent className="space-y-3">
              {team.length === 0 ? (
                <p className="text-sm text-text-muted">
                  No one assigned yet.
                  {canManage && " Use Assign Project below."}
                </p>
              ) : (
                team.map(({ role, person }) =>
                  person ? (
                    <div key={person.id} className="flex items-center gap-3">
                      <Avatar name={person.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-text">{person.name}</p>
                        <p className="text-[11.5px] text-text-faint">
                          {role === "owner" ? "Primary Owner" : "Contributor"}
                        </p>
                      </div>
                    </div>
                  ) : null,
                )
              )}
              {canManage && (
                <div className="pt-2">
                  <ProjectOverviewActions
                    projectId={projectId}
                    projectName={project.name}
                    people={people}
                    currentOwnerId={team.find((t) => t.role === "owner")?.person?.id ?? null}
                    currentContributorIds={team.filter((t) => t.role === "contributor").map((t) => t.person?.id ?? "").filter(Boolean)}
                    mode="team"
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {importedTasks.length > 0 && (
            <Card>
              <CardHeader>Review imported work</CardHeader>
              <CardContent className="space-y-3">
                <p className="text-[13px] leading-relaxed text-text-muted">
                  {importedTasks.length} auto-created task{importedTasks.length === 1 ? "" : "s"} from the old importer.
                  They are not real work — archive them in one click. Project knowledge is not affected.
                </p>
                {canManage && (
                  <ProjectOverviewActions
                    projectId={projectId}
                    projectName={project.name}
                    people={people}
                    currentOwnerId={null}
                    currentContributorIds={[]}
                    mode="archive"
                    importedCount={importedTasks.length}
                  />
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    );
  });
}
