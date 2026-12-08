import type { Repositories } from "@/application/services";
import { TaskVisibilityService } from "@/application/task-visibility-service";
import type { Task, NewTask, TaskChecklistItem } from "@/domain/tasks/task";
import type { TaskContextLinkKind } from "@/domain/types";
import { getWeekStart } from "@/lib/dates";
import { generateId } from "@/lib/utils";
import { ok, err, type Result } from "@/lib/result";
import { runInTransaction } from "@/infrastructure/db/transaction";

export interface CreateTaskInput {
  orgId: string;
  projectId: string;
  assignedTo: string;
  createdBy: string;
  title: string;
  context?: string | null;
  type?: NewTask["type"];
  priority?: NewTask["priority"];
  requiresDailyUpdate?: boolean;
  source?: NewTask["source"];
  plannedWeek?: string | null;
  dueDate?: string | null;
  startDate?: string | null;
  checklist?: TaskChecklistItem[];
  /** Force planned status (draft weekly plan) instead of deriving from week. */
  forcePlanned?: boolean;
  /** Organization timezone for week-boundary calculations. Defaults to UTC. */
  timezone?: string;
}

export interface UpdateTaskInput {
  title?: string;
  context?: string | null;
  priority?: NewTask["priority"];
  type?: NewTask["type"];
  requiresDailyUpdate?: boolean;
  dueDate?: string | null;
  startDate?: string | null;
  plannedWeek?: string | null;
  checklist?: TaskChecklistItem[];
}

export type BulkAction = "cancel" | "complete" | "move_next_week" | "reassign";

export interface BulkTaskInput {
  orgId: string;
  taskIds: string[];
  action: BulkAction;
  actorId: string;
  reassignTo?: string;
}

/**
 * Task lifecycle use cases: create, update, reassign, complete, cancel, bulk manage.
 * Tasks are the only unit of executable work — imports never create them.
 */
export class TaskService {
  private useTransactions: boolean;

  constructor(private repos: Repositories, options: { useTransactions?: boolean } = {}) {
    this.useTransactions = options.useTransactions ?? false;
  }

  async createTask(input: CreateTaskInput): Promise<Result<Task>> {
    if (this.useTransactions) {
      try {
        const result = await runInTransaction((tx) => this.createTaskInner(input, tx));
        if (result.ok) {
          await this.notifyAssignment(result.value, input.createdBy);
        }
        return result;
      } catch (error) {
        return err(error instanceof Error ? error.message : "Failed to create task");
      }
    }
    try {
      const result = await this.createTaskInner(input);
      if (result.ok) {
        await this.notifyAssignment(result.value, input.createdBy);
      }
      return result;
    } catch (error) {
      return err(error instanceof Error ? error.message : "Failed to create task");
    }
  }

  private async notifyAssignment(task: Task, createdBy: string): Promise<void> {
    if (task.assignedTo && task.assignedTo !== createdBy) {
      try {
        await this.repos.notifications.create({
          orgId: task.orgId,
          personId: task.assignedTo,
          type: "TASK_ASSIGNED",
          title: "New task assigned",
          message: task.title,
          linkHref: `/tasks/${task.id}`,
        });
      } catch {
        // Notification is best-effort; task creation must not fail
      }
    }
  }

  private async createTaskInner(input: CreateTaskInput, tx?: Parameters<Parameters<typeof runInTransaction>[0]>[0]): Promise<Result<Task>> {
    const project = await this.repos.projects.getById(input.projectId, tx);
    if (!project || project.orgId !== input.orgId) {
      return err("Project not found");
    }
    const assignee = await this.repos.people.getById(input.assignedTo, tx);
    if (!assignee || assignee.orgId !== input.orgId) {
      return err("Assignee not found");
    }

    const timezone = input.timezone ?? "UTC";
    const currentWeekStart = getWeekStart(timezone);
    const resolvedWeek = TaskVisibilityService.defaultPlannedWeek(input.plannedWeek, timezone);
    const isFutureWeek = !!resolvedWeek && resolvedWeek > currentWeekStart;
    const status = input.forcePlanned || isFutureWeek ? "planned" : "active";

    const task = await this.repos.tasks.create({
      orgId: input.orgId,
      projectId: input.projectId,
      assignedTo: input.assignedTo,
      createdBy: input.createdBy,
      type: input.type ?? "feature",
      title: input.title,
      context: input.context ?? null,
      priority: input.priority ?? "normal",
      requiresDailyUpdate: input.requiresDailyUpdate ?? true,
      source: input.source ?? "manual",
      plannedWeek: resolvedWeek,
      startDate: input.startDate ?? null,
      dueDate: input.dueDate ?? null,
      checklist: input.checklist ?? [],
    }, tx);

    if (status === "planned") {
      await this.repos.tasks.updateState(task.id, { status: "planned" }, tx);
    }

    const team = await this.repos.projectAssignments.getByProject(input.projectId, tx);
    if (!team.some((a) => a.personId === input.assignedTo)) {
      await this.repos.projectAssignments.upsert({
        orgId: input.orgId,
        projectId: input.projectId,
        personId: input.assignedTo,
        role: "contributor",
        assignedBy: input.createdBy,
      }, tx);
    }

    await this.repos.events.create({
      orgId: input.orgId,
      projectId: input.projectId,
      taskId: task.id,
      actorId: input.createdBy,
      eventType: "TASK_CREATED",
      payload: {
        title: task.title,
        assignedTo: task.assignedTo,
        source: task.source,
        plannedWeek: task.plannedWeek,
      },
    }, tx);

    await this.repos.events.create({
      orgId: input.orgId,
      projectId: input.projectId,
      taskId: task.id,
      actorId: input.createdBy,
      eventType: "TASK_ASSIGNED",
      payload: { assignedTo: task.assignedTo },
    }, tx);

    return ok(task);
  }

  async updateTask(orgId: string, taskId: string, input: UpdateTaskInput, actorId: string): Promise<Result<Task>> {
    const task = await this.repos.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) {
      return err("Task not found");
    }
    const updated = await this.repos.tasks.update(taskId, input);
    await this.repos.events.create({
      orgId,
      projectId: task.projectId,
      taskId,
      actorId,
      eventType: "TASK_UPDATED",
      payload: { fields: Object.keys(input) },
    });
    return ok(updated);
  }

  async reassignTask(orgId: string, taskId: string, newAssigneeId: string, actorId: string): Promise<Result<Task>> {
    const task = await this.repos.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) {
      return err("Task not found");
    }
    const assignee = await this.repos.people.getById(newAssigneeId);
    if (!assignee || assignee.orgId !== orgId) {
      return err("Assignee not found");
    }
    if (task.assignedTo === newAssigneeId) {
      return ok(task);
    }
    const previousAssignee = task.assignedTo;
    const updated = await this.repos.tasks.update(taskId, {
      assignedTo: newAssigneeId,
      seenAt: null,
      acknowledgedAt: null,
      startedAt: null,
      submittedAt: null,
    });
    const team = await this.repos.projectAssignments.getByProject(task.projectId);
    if (!team.some((a) => a.personId === newAssigneeId)) {
      await this.repos.projectAssignments.upsert({
        orgId,
        projectId: task.projectId,
        personId: newAssigneeId,
        role: "contributor",
        assignedBy: actorId,
      });
    }
    await this.repos.events.create({
      orgId,
      projectId: task.projectId,
      taskId,
      actorId,
      eventType: "TASK_REASSIGNED",
      payload: { from: previousAssignee, to: newAssigneeId },
    });

    if (newAssigneeId !== actorId) {
      await this.repos.notifications.create({
        orgId,
        personId: newAssigneeId,
        type: "TASK_REASSIGNED",
        title: "Task reassigned to you",
        message: task.title,
        linkHref: `/tasks/${task.id}`,
      });
    }

    return ok(updated);
  }

  async completeTask(orgId: string, taskId: string, actorId: string): Promise<Result<Task>> {
    const task = await this.repos.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) {
      return err("Task not found");
    }
    const state = await this.repos.tasks.getState(taskId);
    if (state?.status === "completed") return ok(task);

    await this.repos.tasks.updateState(taskId, { status: "completed", openBlockerId: null });
    const updated = await this.repos.tasks.update(taskId, { completedAt: new Date() });

    if (state?.openBlockerId) {
      await this.repos.blockers.resolve(state.openBlockerId);
    }

    await this.repos.events.create({
      orgId,
      projectId: task.projectId,
      taskId,
      actorId,
      eventType: "TASK_COMPLETED",
      payload: { title: task.title },
    });
    return ok(updated);
  }

  async cancelTask(orgId: string, taskId: string, actorId: string, reason?: string): Promise<Result<Task>> {
    const task = await this.repos.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) {
      return err("Task not found");
    }
    const state = await this.repos.tasks.getState(taskId);
    if (state?.status === "cancelled") return ok(task);

    await this.repos.tasks.updateState(taskId, { status: "cancelled" });
    const updated = await this.repos.tasks.update(taskId, {});

    if (state?.openBlockerId) {
      await this.repos.blockers.resolve(state.openBlockerId);
    }

    await this.repos.events.create({
      orgId,
      projectId: task.projectId,
      taskId,
      actorId,
      eventType: "TASK_CANCELLED",
      payload: { title: task.title, reason: reason ?? null },
    });
    return ok(updated);
  }

  async reopenTask(orgId: string, taskId: string, actorId: string): Promise<Result<Task>> {
    const task = await this.repos.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) {
      return err("Task not found");
    }
    await this.repos.tasks.updateState(taskId, { status: "active" });
    const updated = await this.repos.tasks.update(taskId, { completedAt: null });
    await this.repos.events.create({
      orgId,
      projectId: task.projectId,
      taskId,
      actorId,
      eventType: "TASK_UPDATED",
      payload: { action: "reopened" },
    });
    return ok(updated);
  }

  async bulkApply(input: BulkTaskInput): Promise<Result<{ affected: number }>> {
    let affected = 0;
    for (const taskId of input.taskIds) {
      let result: Result<Task> | null = null;
      if (input.action === "cancel") {
        result = await this.cancelTask(input.orgId, taskId, input.actorId, "bulk action");
      } else if (input.action === "complete") {
        result = await this.completeTask(input.orgId, taskId, input.actorId);
      } else if (input.action === "reassign" && input.reassignTo) {
        result = await this.reassignTask(input.orgId, taskId, input.reassignTo, input.actorId);
      } else if (input.action === "move_next_week") {
        const task = await this.repos.tasks.getById(taskId);
        if (task && task.orgId === input.orgId) {
          const nextWeek = getWeekStart("UTC");
          const d = new Date(`${nextWeek}T00:00:00Z`);
          d.setUTCDate(d.getUTCDate() + 7);
          const moved = await this.repos.tasks.update(taskId, { plannedWeek: d.toISOString().slice(0, 10) });
          // Work moved to a future week becomes planned again so it does not
          // count as active execution until that week arrives.
          const state = await this.repos.tasks.getState(taskId);
          if (state && (state.status === "active" || state.status === "blocked")) {
            await this.repos.tasks.updateState(taskId, { status: "planned" });
          }
          await this.repos.events.create({
            orgId: input.orgId,
            projectId: task.projectId,
            taskId,
            actorId: input.actorId,
            eventType: "TASK_UPDATED",
            payload: { action: "moved_next_week", plannedWeek: moved.plannedWeek },
          });
          result = ok(moved);
        }
      }
      if (result && result.ok) affected += 1;
    }
    return ok({ affected });
  }

  /**
   * Archive all auto-created imported work for a project (the old importer's junk).
   * Knowledge is untouched — only tasks with source='import' are cancelled.
   */
  async archiveImportedTasks(orgId: string, projectId: string, actorId: string): Promise<Result<{ archived: number }>> {
    const projectTasks = await this.repos.tasks.getByProjectId(projectId);
    const importedTasks = projectTasks.filter((t) => t.source === "import");
    let archived = 0;
    for (const task of importedTasks) {
      const state = await this.repos.tasks.getState(task.id);
      if (state?.status === "completed" || state?.status === "cancelled") continue;
      await this.repos.tasks.updateState(task.id, { status: "cancelled" });
      if (state?.openBlockerId) {
        await this.repos.blockers.resolve(state.openBlockerId);
      }
      archived += 1;
    }
    if (archived > 0) {
      await this.repos.events.create({
        orgId,
        projectId,
        taskId: null,
        actorId,
        eventType: "TASK_UPDATED",
        payload: { action: "archive_imported", archived },
      });
    }
    return ok({ archived });
  }

  /** Attach a client message to a task as a context reference (no content duplication). */
  async linkClientMessage(orgId: string, taskId: string, messageId: string, actorId: string): Promise<Result<void>> {
    const task = await this.repos.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) {
      return err("Task not found");
    }
    const message = await this.repos.messages.getById(messageId);
    if (!message || message.orgId !== orgId) {
      return err("Message not found");
    }

    const existing = await this.repos.taskContextLinks.getByTarget("client_message", messageId);
    if (existing.some((l) => l.taskId === taskId)) {
      return ok(undefined);
    }

    await this.repos.taskContextLinks.create({
      orgId,
      taskId,
      kind: "client_message",
      targetId: messageId,
      label: message.text.replace(/\s+/g, " ").trim().slice(0, 120),
      createdBy: actorId,
    });

    await this.repos.events.create({
      orgId,
      projectId: task.projectId,
      taskId,
      actorId,
      eventType: "CLIENT_MESSAGE_LINKED_TO_TASK",
      payload: { messageId, taskTitle: task.title },
    });
    return ok(undefined);
  }

  async addContextLink(
    orgId: string,
    taskId: string,
    kind: TaskContextLinkKind,
    label: string,
    targetId: string | null,
    url: string | null,
    actorId: string,
  ): Promise<Result<void>> {
    const task = await this.repos.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) {
      return err("Task not found");
    }
    await this.repos.taskContextLinks.create({
      orgId,
      taskId,
      kind,
      targetId,
      label,
      url,
      createdBy: actorId,
    });
    await this.repos.events.create({
      orgId,
      projectId: task.projectId,
      taskId,
      actorId,
      eventType: "TASK_UPDATED",
      payload: { action: "context_linked", kind, label },
    });
    return ok(undefined);
  }

  /** Toggle a checklist item; the task remains the accountable unit. */
  async toggleChecklistItem(orgId: string, taskId: string, itemId: string, done: boolean, _actorId: string): Promise<Result<Task>> {
    const task = await this.repos.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) {
      return err("Task not found");
    }
    const checklist = task.checklist.map((item) =>
      item.id === itemId ? { ...item, done } : item,
    );
    const updated = await this.repos.tasks.update(taskId, { checklist });
    return ok(updated);
  }

  async addChecklistItem(orgId: string, taskId: string, text: string, _actorId: string): Promise<Result<Task>> {
    const task = await this.repos.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) {
      return err("Task not found");
    }
    const item: TaskChecklistItem = { id: generateId(), text, done: false };
    const checklist = [...task.checklist, item];
    const updated = await this.repos.tasks.update(taskId, { checklist });
    return ok(updated);
  }
}
