import type { Repositories } from "@/application/services";
import type { Task } from "@/domain/tasks/task";
import { getWeekStart } from "@/lib/dates";

export interface TaskWithStatus {
  task: Task;
  status: string;
}

export interface PersonTaskSummary {
  personId: string;
  personName: string;
  role: string;
  teamId: string | null;
  weekTaskCount: number;
  weekCompletedCount: number;
  weekActiveCount: number;
  weekBlockedCount: number;
  weekPlannedCount: number;
  focusCount: number;
  updatedTodayCount: number;
  pendingTodayCount: number;
  lastUpdateAt: string | null;
}

export interface OrgTaskSummary {
  totalWeekTasks: number;
  completed: number;
  blocked: number;
  active: number;
  planned: number;
}

/**
 * Canonical task aggregation layer.
 *
 * Every page that displays task counts (Weekly Plan, Overview, People,
 * Person Detail, This Week, Project Cockpit) must use this service so
 * that "tasks this week" means the same thing everywhere.
 *
 * Canonical definitions:
 * - Tasks this week: plannedWeek === weekStart (any status except cancelled)
 * - Active this week: tasks this week with status active/blocked
 * - Completed this week: tasks this week with status completed
 * - Blocked this week: tasks this week with status blocked
 * - Planned this week: tasks this week with status planned
 * - Focus tasks: active/blocked tasks where plannedWeek is null or <= weekStart
 * - Needs update today: focus tasks requiring daily update without today's update
 * - Last update: most recent task update date across a person's assigned tasks
 */
export class TaskVisibilityService {
  constructor(private repos: Repositories) {}

  /**
   * Ensure every task has a plannedWeek. Tasks created without a week
   * default to the current week so they appear in weekly views.
   */
  static defaultPlannedWeek(plannedWeek: string | null | undefined, timezone: string): string | null {
    if (plannedWeek) return plannedWeek;
    return getWeekStart(timezone);
  }

  /**
   * Get all tasks for an org with their statuses, filtered to a specific week.
   * Includes tasks where plannedWeek === weekStart.
   */
  async getTasksForWeek(orgId: string, weekStart: string): Promise<TaskWithStatus[]> {
    const weekTasks = await this.repos.tasks.getByOrgAndWeek(orgId, weekStart);
    const states = await this.repos.tasks.getStatesByTaskIds(weekTasks.map((t) => t.id));
    return weekTasks.map((task) => ({
      task,
      status: states.get(task.id)?.status ?? "active",
    }));
  }

  /**
   * Get all active/blocked tasks for a person that need attention.
   * Includes tasks with plannedWeek <= weekStart or null plannedWeek.
   */
  async getFocusTasks(personId: string, orgId: string, weekStart: string): Promise<TaskWithStatus[]> {
    const allTasks = await this.repos.tasks.getByAssignee(personId);
    const states = await this.repos.tasks.getStatesByTaskIds(allTasks.map((t) => t.id));
    return allTasks
      .map((task) => ({ task, status: states.get(task.id)?.status ?? "active" }))
      .filter(({ task, status }) =>
        (status === "active" || status === "blocked") &&
        (!task.plannedWeek || task.plannedWeek <= weekStart)
      );
  }

  /**
   * Build per-person task summaries for the weekly plan / people page.
   */
  async getPersonSummaries(
    orgId: string,
    weekStart: string,
    workDate: string,
    options: { includeInactive?: boolean } = {},
  ): Promise<PersonTaskSummary[]> {
    const allTasks = await this.repos.tasks.getByOrgId(orgId);
    // States depend on the task ids; people and today's updates are independent.
    const [states, allPeople, todayUpdates] = await Promise.all([
      this.repos.tasks.getStatesByTaskIds(allTasks.map((t) => t.id)),
      this.repos.people.getByOrgId(orgId),
      this.repos.taskUpdates.getByOrgAndDate(orgId, workDate),
    ]);

    const activePeople = options.includeInactive ? allPeople : allPeople.filter((p) => p.active);
    const updatedTaskIds = new Set(todayUpdates.map((u) => u.taskId));

    const withStatus = allTasks.map((task) => {
      const state = states.get(task.id);
      return {
        task,
        status: state?.status ?? "active",
        lastUpdateAt: state?.lastUpdateAt ?? null,
      };
    });

    return activePeople.map((person) => {
      const personTasks = withStatus.filter(({ task }) => task.assignedTo === person.id);

      const weekTasks = personTasks.filter(
        ({ task, status }) => task.plannedWeek === weekStart && status !== "cancelled",
      );
      const weekCompleted = weekTasks.filter(({ status }) => status === "completed").length;
      const weekActive = weekTasks.filter(({ status }) => status === "active").length;
      const weekBlocked = weekTasks.filter(({ status }) => status === "blocked").length;
      const weekPlanned = weekTasks.filter(({ status }) => status === "planned").length;

      const focusTasks = personTasks.filter(
        ({ task, status }) =>
          (status === "active" || status === "blocked") &&
          (!task.plannedWeek || task.plannedWeek <= weekStart),
      );
      const accountable = focusTasks.filter(({ task }) => task.requiresDailyUpdate);
      const updatedToday = accountable.filter(({ task }) => updatedTaskIds.has(task.id)).length;
      const pendingToday = accountable.length - updatedToday;

      const lastUpdateAt = personTasks.reduce<string | null>((latest, { lastUpdateAt }) => {
        if (!lastUpdateAt) return latest;
        return !latest || lastUpdateAt > latest ? lastUpdateAt : latest;
      }, null);

      return {
        personId: person.id,
        personName: person.name,
        role: person.role,
        teamId: null,
        weekTaskCount: weekTasks.length,
        weekCompletedCount: weekCompleted,
        weekActiveCount: weekActive,
        weekBlockedCount: weekBlocked,
        weekPlannedCount: weekPlanned,
        focusCount: focusTasks.length,
        updatedTodayCount: updatedToday,
        pendingTodayCount: pendingToday,
        lastUpdateAt,
      };
    });
  }

  /**
   * Org-wide task summary for the weekly plan header.
   */
  async getOrgSummary(orgId: string, weekStart: string): Promise<OrgTaskSummary> {
    const weekTasks = await this.getTasksForWeek(orgId, weekStart);
    const nonCancelled = weekTasks.filter(({ status }) => status !== "cancelled");
    return {
      totalWeekTasks: nonCancelled.length,
      completed: nonCancelled.filter(({ status }) => status === "completed").length,
      blocked: nonCancelled.filter(({ status }) => status === "blocked").length,
      active: nonCancelled.filter(({ status }) => status === "active").length,
      planned: nonCancelled.filter(({ status }) => status === "planned").length,
    };
  }

  /**
   * Activate planned tasks whose week has arrived.
   */
  async activateDue(orgId: string, timezone: string): Promise<number> {
    const weekStart = getWeekStart(timezone);
    return this.repos.tasks.activateDueForOrg(orgId, weekStart);
  }
}
