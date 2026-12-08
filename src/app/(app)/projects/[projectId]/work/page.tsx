import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { can } from "@/application/authorization";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { getWeekStart, formatWeekRange, addWeeks } from "@/lib/dates";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { PageContainer } from "@/components/ui/page-container";
import { TaskCard } from "@/components/task/task-card";
import { WorkTabActions } from "./work-actions";

export default async function ProjectWorkPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  const orgId = authUser.organization.id;

  try {
    return await withContainer(() => sessionCookie ?? null, orgId, async (container) => {
      const { repositories } = container;

      const project = await repositories.projects.getById(projectId);
      if (!project || project.orgId !== orgId) notFound();

      const tz = authUser.organization.timezone ?? "UTC";
      const weekStart = getWeekStart(tz);
      await repositories.tasks.activateDueForOrg(orgId, weekStart);

      const tasks = await repositories.tasks.getByProjectId(projectId);
      const canManage = can(authUser.person, "project:edit");

      const taskIds = tasks.map((t) => t.id);
      const assigneeIds = [...new Set(tasks.map((t) => t.assignedTo))];
      const [states, assignees, blockerMap] = await Promise.all([
        repositories.tasks.getStatesByTaskIds(taskIds),
        repositories.people.getByIds(assigneeIds),
        repositories.blockers.getByTaskIds(taskIds),
      ]);

      const taskData = tasks.map((task) => {
        const state = states.get(task.id);
        const assignee = assignees.get(task.assignedTo);
        const taskBlockers = blockerMap.get(task.id) ?? [];
        const openBlocker = taskBlockers.find((b) => b.status === "active");
        return {
          task,
          status: state?.status ?? "active",
          assigneeName: assignee?.name ?? "Unknown",
          openBlocker: openBlocker?.description ?? null,
        };
      });

      const visible = taskData.filter(({ task, status }) =>
        status !== "cancelled" || task.source === "import",
      );

      const thisWeek = visible.filter(({ task }) => task.plannedWeek === weekStart);
      const upcoming = visible.filter(
        ({ task }) => task.plannedWeek && task.plannedWeek > weekStart,
      );
      const unbinned = visible.filter(
        ({ task, status }) => !task.plannedWeek && (status === "active" || status === "blocked"),
      );
      const completed = visible.filter(({ status }) => status === "completed")
        .sort((a, b) => (b.task.completedAt?.getTime() ?? 0) - (a.task.completedAt?.getTime() ?? 0));
      const imported = visible.filter(({ task, status }) => task.source === "import" && status !== "cancelled" && status !== "completed");

      const projectName = project.name;
      const people = (await repositories.people.getByOrgId(orgId))
        .filter((p) => p.active)
        .map((p) => ({ id: p.id, name: p.name }));

      function toCard({ task, status, assigneeName, openBlocker }: (typeof taskData)[number]) {
        return {
          id: task.id,
          projectId: task.projectId,
          title: task.title,
          priority: task.priority,
          status,
          projectName,
          assigneeName,
          hasUpdateToday: false,
          lastUpdateNote: task.context,
          lastUpdateChoice: null,
          dueDate: task.dueDate,
          openBlocker,
          source: task.source,
          checklistTotal: task.checklist.length,
          checklistDone: task.checklist.filter((i) => i.done).length,
        };
      }

      return (
        <PageContainer>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-text">Work</h2>
              <p className="text-[13px] text-text-muted">
                This week, upcoming, and completed. Old work stays out of the way.
              </p>
            </div>
            {canManage && (
              <WorkTabActions
                projectId={projectId}
                projectName={project.name}
                people={people}
                importedCount={imported.length}
              />
            )}
          </div>

          <div className="space-y-8">
            <section>
              <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
                This Week · {formatWeekRange(weekStart)}
              </p>
              {thisWeek.length === 0 ? (
                <Card className="p-5">
                  <p className="text-sm text-text-muted">No tasks planned for this week.</p>
                </Card>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {thisWeek.map((entry) => (
                    <TaskCard key={entry.task.id} task={toCard(entry)} />
                  ))}
                </div>
              )}
            </section>

            {unbinned.length > 0 && (
              <section>
                <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">Ongoing</p>
                <div className="grid gap-3 md:grid-cols-2">
                  {unbinned.map((entry) => (
                    <TaskCard key={entry.task.id} task={toCard(entry)} />
                  ))}
                </div>
              </section>
            )}

            {upcoming.length > 0 && (
              <section>
                <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
                  Upcoming · from {formatWeekRange(addWeeks(weekStart, 1))}
                </p>
                <div className="grid gap-3 md:grid-cols-2">
                  {upcoming.map((entry) => (
                    <TaskCard key={entry.task.id} task={toCard(entry)} />
                  ))}
                </div>
              </section>
            )}

            <section>
              <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">Completed</p>
              {completed.length === 0 ? (
                <Card className="p-5">
                  <p className="text-sm text-text-muted">Nothing completed yet.</p>
                </Card>
              ) : (
                <Card className="divide-y divide-border-subtle p-0">
                  {completed.slice(0, 10).map(({ task, status, assigneeName }) => (
                    <Link key={task.id} href={`/tasks/${task.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-surface-muted">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] text-text-muted line-through">{task.title}</p>
                        <p className="text-[11.5px] text-text-faint">{assigneeName}</p>
                      </div>
                      <StatusBadge status={status} />
                    </Link>
                  ))}
                </Card>
              )}
            </section>
          </div>
        </PageContainer>
      );
    });
  } catch (error) {
    console.error("[WorkPage] Error:", error instanceof Error ? error.message : String(error));
    return (
      <PageContainer>
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-text">Unable to load project work</p>
          <p className="mt-1 text-xs text-text-muted">
            {error instanceof Error ? error.message : "An unexpected error occurred"}
          </p>
        </Card>
      </PageContainer>
    );
  }
}
