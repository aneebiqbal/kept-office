import Link from "next/link";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getWeekStart, formatWeekRange } from "@/lib/dates";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { Card } from "@/components/ui/card";
import { PageContainer, SectionHeading } from "@/components/ui/page-container";
import { StatusBadge } from "@/components/ui/badge";

export default async function ThisWeekPage() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  const orgId = authUser.organization.id;

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;

    const timezone = authUser.organization.timezone;
    const weekStart = getWeekStart(timezone);

    await repositories.tasks.activateDueForAssignee(authUser.person.id, weekStart);
    const userTasks = await repositories.tasks.getByAssignee(authUser.person.id);

    const weekTasks = userTasks.filter((t) => t.plannedWeek === weekStart);
    const unbinnedActive = userTasks.filter((t) => !t.plannedWeek);

    const tasksToEnrich = [...weekTasks, ...unbinnedActive];
    const [stateMap, projectMap] = await Promise.all([
      repositories.tasks.getStatesByTaskIds(tasksToEnrich.map((t) => t.id)),
      repositories.projects.getByIds([...new Set(tasksToEnrich.map((t) => t.projectId))]),
    ]);

    const enriched = tasksToEnrich.map((task) => ({
      id: task.id,
      title: task.title,
      status: stateMap.get(task.id)?.status ?? "active",
      priority: task.priority,
      dueDate: task.dueDate,
      projectName: projectMap.get(task.projectId)?.name ?? "Project",
      plannedWeek: task.plannedWeek,
    }));

    const byProject = new Map<string, typeof enriched>();
    for (const task of enriched) {
      const list = byProject.get(task.projectName) ?? [];
      list.push(task);
      byProject.set(task.projectName, list);
    }

    const completedCount = enriched.filter((t) => t.status === "completed").length;

    return (
      <PageContainer>
        <div className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-text md:text-3xl">This Week</h1>
          <p className="mt-2 text-[15px] text-text-muted">
            {formatWeekRange(weekStart)} · {completedCount} / {enriched.length} completed
          </p>
        </div>

        {enriched.length === 0 ? (
          <Card className="p-8">
            <p className="text-[15px] font-medium text-text">No work assigned for this week</p>
            <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
              Your admin plans the week from the Weekly Plan. Check <Link href="/today" className="text-primary hover:underline">Today</Link> for live tasks.
            </p>
          </Card>
        ) : (
          <div className="space-y-8">
            {Array.from(byProject.entries()).map(([projectName, tasks]) => (
              <section key={projectName}>
                <SectionHeading title={projectName} />
                <Card className="divide-y divide-border-subtle p-0">
                  {tasks.map((task) => (
                    <Link
                      key={task.id}
                      href={`/tasks/${task.id}`}
                      className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-muted"
                    >
                      <div className="min-w-0">
                        <p className={`text-[14.5px] font-medium ${task.status === "completed" ? "text-text-muted line-through" : "text-text"}`}>
                          {task.title}
                        </p>
                        <div className="mt-1 flex items-center gap-3">
                          <StatusBadge status={task.status} />
                          {task.dueDate && (
                            <span className="text-[12px] text-text-muted">
                              Due {new Date(`${task.dueDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" })}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  ))}
                </Card>
              </section>
            ))}
          </div>
        )}
      </PageContainer>
    );
  });
}
