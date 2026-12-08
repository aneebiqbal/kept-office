import type { Repositories } from "@/application/services";
import { TaskVisibilityService } from "@/application/task-visibility-service";
import type { WeeklyPlan } from "@/domain/plans/weekly-plan";
import type { Task } from "@/domain/tasks/task";
import { addWeeks } from "@/lib/dates";
import { ok, type Result } from "@/lib/result";

export interface WeekBoardTask {
  task: Task;
  status: string;
}

export interface WeekBoardPerson {
  id: string;
  name: string;
  role: string;
  tasks: WeekBoardTask[];
}

export interface WeekBoard {
  weekStart: string;
  plan: WeeklyPlan | null;
  people: WeekBoardPerson[];
}

/**
 * Weekly planning: the admin's Sunday workflow.
 * Plan the whole team in minutes, publish when ready.
 */
export class WeeklyPlanService {
  private useTransactions: boolean;

  constructor(private repos: Repositories, options: { useTransactions?: boolean } = {}) {
    this.useTransactions = options.useTransactions ?? false;
  }

  async getWeekBoard(orgId: string, weekStart: string, timezone: string): Promise<WeekBoard> {
    const visibility = new TaskVisibilityService(this.repos);
    await visibility.activateDue(orgId, timezone);

    const plan = await this.repos.weeklyPlans.getByOrgAndWeek(orgId, weekStart);
    const weekTasks = await this.repos.tasks.getByOrgAndWeek(orgId, weekStart);
    const states = await this.repos.tasks.getStatesByTaskIds(weekTasks.map((t) => t.id));

    const taskStatuses = new Map<string, string>();
    for (const task of weekTasks) {
      taskStatuses.set(task.id, states.get(task.id)?.status ?? "active");
    }

    const orgPeople = (await this.repos.people.getByOrgId(orgId))
      .filter((p) => p.active);

    const peopleIds = new Set<string>();
    const people: WeekBoardPerson[] = [];

    for (const person of orgPeople) {
      const personTasks = weekTasks.filter((t) => t.assignedTo === person.id);
      people.push({
        id: person.id,
        name: person.name,
        role: person.role,
        tasks: personTasks.map((task) => ({ task, status: taskStatuses.get(task.id) ?? "active" })),
      });
      peopleIds.add(person.id);
    }

    // Include people who have tasks this week even if inactive now
    for (const task of weekTasks) {
      if (!peopleIds.has(task.assignedTo)) {
        const person = await this.repos.people.getById(task.assignedTo);
        if (person) {
          const existing = people.find((p) => p.id === person.id);
          if (existing) {
            existing.tasks.push({ task, status: taskStatuses.get(task.id) ?? "active" });
          } else {
            people.push({
              id: person.id,
              name: person.name,
              role: person.role,
              tasks: [{ task, status: taskStatuses.get(task.id) ?? "active" }],
            });
            peopleIds.add(person.id);
          }
        }
      }
    }

    return { weekStart, plan, people };
  }

  async ensurePlan(orgId: string, weekStart: string, createdBy: string): Promise<WeeklyPlan> {
    const existing = await this.repos.weeklyPlans.getByOrgAndWeek(orgId, weekStart);
    if (existing) return existing;
    const plan = await this.repos.weeklyPlans.getOrCreate(orgId, weekStart, createdBy);
    await this.repos.events.create({
      orgId,
      projectId: null,
      taskId: null,
      actorId: createdBy,
      eventType: "WEEKLY_PLAN_CREATED",
      payload: { weekStart: plan.weekStart },
    });
    return plan;
  }

  /**
   * Publish the week: planned tasks become active and appear on developers' screens.
   */
  async publishWeek(orgId: string, weekStart: string, actorId: string, timezone: string): Promise<Result<{ activated: number }>> {
    const plan = await this.ensurePlan(orgId, weekStart, actorId);

    const weekTasks = await this.repos.tasks.getByOrgAndWeek(orgId, weekStart);
    const states = await this.repos.tasks.getStatesByTaskIds(weekTasks.map((t) => t.id));
    let activated = 0;
    for (const task of weekTasks) {
      const status = states.get(task.id)?.status ?? "active";
      if (status === "planned") {
        await this.repos.tasks.updateState(task.id, { status: "active" });
        activated += 1;
      }
    }

    if (plan.status !== "published") {
      await this.repos.weeklyPlans.publish(plan.id);
      await this.repos.events.create({
        orgId,
        projectId: null,
        taskId: null,
        actorId,
        eventType: "WEEKLY_PLAN_PUBLISHED",
        payload: { weekStart, activated },
      });
    }
    void timezone;
    return ok({ activated });
  }

  /**
   * Copy unfinished/recurring tasks from last week into this week as planned drafts.
   * Admin reviews before publishing — nothing is carried forward automatically.
   */
  async duplicateLastWeek(
    orgId: string,
    targetWeekStart: string,
    actorId: string,
    ): Promise<Result<{ created: number }>> {
    const sourceWeekStart = addWeeks(targetWeekStart, -1);
    const sourceTasks = await this.repos.tasks.getByOrgAndWeek(orgId, sourceWeekStart);

    const existingTargetTasks = await this.repos.tasks.getByOrgAndWeek(orgId, targetWeekStart);
    const existingTitles = new Set(
      existingTargetTasks.map((t) => `${t.assignedTo}:${t.title.toLowerCase()}`),
    );

    let created = 0;
    for (const task of sourceTasks) {
      const state = await this.repos.tasks.getState(task.id);
      const status = state?.status ?? "active";
      // Carry forward only unfinished or explicitly recurring work
      if (status === "completed" || status === "cancelled") continue;

      const key = `${task.assignedTo}:${task.title.toLowerCase()}`;
      if (existingTitles.has(key)) continue;

      const newTask = await this.repos.tasks.create({
        orgId,
        projectId: task.projectId,
        assignedTo: task.assignedTo,
        createdBy: actorId,
        type: task.type,
        title: task.title,
        context: task.context,
        priority: task.priority,
        requiresDailyUpdate: task.requiresDailyUpdate,
        source: "weekly_plan",
        plannedWeek: targetWeekStart,
        startDate: null,
        dueDate: null,
        checklist: task.checklist.map((item) => ({ ...item, done: false })),
      });
      await this.repos.tasks.updateState(newTask.id, { status: "planned" });
      existingTitles.add(key);
      created += 1;
    }

    if (created > 0) {
      await this.ensurePlan(orgId, targetWeekStart, actorId);
    }
    return ok({ created });
  }
}
