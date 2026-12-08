import type { OrganizationRepository } from "@/infrastructure/repositories/contracts/organization";
import type { PersonRepository } from "@/infrastructure/repositories/contracts/person";
import type { ProjectRepository } from "@/infrastructure/repositories/contracts/project";
import type { TaskRepository } from "@/infrastructure/repositories/contracts/task";
import type { TaskUpdateRepository } from "@/infrastructure/repositories/contracts/task-update";
import type { WeeklyPlanRepository } from "@/infrastructure/repositories/contracts/weekly-plan";
import type { ProjectAssignmentRepository } from "@/infrastructure/repositories/contracts/project-assignment";
import type { TaskContextLinkRepository } from "@/infrastructure/repositories/contracts/task-context-link";
import type { KnowledgeRepository } from "@/infrastructure/repositories/contracts/knowledge";
import type { OrganizationAiRepository } from "@/infrastructure/repositories/contracts/organization-ai";
import type { GitHubRepository } from "@/infrastructure/repositories/contracts/github";
import type { KnowledgeMaintenanceRepository } from "@/infrastructure/repositories/contracts/knowledge-maintenance";
import type { BlockerRepository } from "@/infrastructure/repositories/contracts/blocker";
import type { CommitmentRepository } from "@/infrastructure/repositories/contracts/commitment";
import type { MessageRepository } from "@/infrastructure/repositories/contracts/message";
import type { EventRepository } from "@/infrastructure/repositories/contracts/event";
import type { ClientRepository } from "@/infrastructure/repositories/contracts/client";
import type { NotificationRepository } from "@/infrastructure/repositories/contracts/notification";
import type { WorkSessionRepository } from "@/infrastructure/repositories/contracts/work-session";
import type { TaskAttachmentRepository } from "@/infrastructure/repositories/contracts/task-attachment";
import type { QATaskRepository } from "@/infrastructure/repositories/contracts/qa-task";
import type { QATaskAttachmentRepository } from "@/infrastructure/repositories/contracts/qa-task-attachment";
import type { TeamRepository, TeamMemberRepository } from "@/infrastructure/repositories/contracts/team";
import type { OrganizationInviteRepository } from "@/infrastructure/repositories/contracts/invite";
import type { BreakSessionRepository } from "@/infrastructure/repositories/contracts/break";
import type { TaskUpdate, UpdateChoice } from "@/domain/tasks/task-update";
import { getWorkDate, getWeekStart } from "@/lib/dates";
import { ok, err, type Result } from "@/lib/result";
import { runInTransaction } from "@/infrastructure/db/transaction";

export interface Repositories {
  organizations: OrganizationRepository;
  people: PersonRepository;
  clients: ClientRepository;
  projects: ProjectRepository;
  tasks: TaskRepository;
  taskUpdates: TaskUpdateRepository;
  weeklyPlans: WeeklyPlanRepository;
  projectAssignments: ProjectAssignmentRepository;
  taskContextLinks: TaskContextLinkRepository;
  knowledge: KnowledgeRepository;
  organizationAi: OrganizationAiRepository;
  github: GitHubRepository;
  knowledgeMaintenance: KnowledgeMaintenanceRepository;
  blockers: BlockerRepository;
  commitments: CommitmentRepository;
  messages: MessageRepository;
  events: EventRepository;
  notifications: NotificationRepository;
  workSessions: WorkSessionRepository;
  taskAttachments: TaskAttachmentRepository;
  qaTasks: QATaskRepository;
  qaTaskAttachments: QATaskAttachmentRepository;
  teams: TeamRepository;
  teamMembers: TeamMemberRepository;
  invites: OrganizationInviteRepository;
  breakSessions: BreakSessionRepository;
}

export interface CreateTaskUpdateInput {
  orgId: string;
  taskId: string;
  personId: string;
  projectId: string;
  choice: UpdateChoice;
  note?: string | null;
  workDate: string;
  timezone: string;
  waitingOnType?: string | null;
  waitingOnPersonId?: string | null;
}

export interface DayCloseStatus {
  canClose: boolean;
  missingUpdates: Array<{
    taskId: string;
    title: string;
    projectId: string;
  }>;
  totalRequired: number;
  completed: number;
}

export interface ConfirmCommitmentInput {
  orgId: string;
  projectId: string;
  taskId?: string | null;
  ownerId: string;
  text: string;
  dueAt?: Date | null;
  sourceMessageId?: string | null;
}

export class ApplicationService {
  private useTransactions: boolean;

  constructor(private repos: Repositories, options: { useTransactions?: boolean } = {}) {
    this.useTransactions = options.useTransactions ?? false;
  }

  async getWorkDate(orgId: string, now: Date = new Date()): Promise<string> {
    const org = await this.repos.organizations.getById(orgId);
    if (!org) return getWorkDate("UTC", now);
    return getWorkDate(org.timezone, now);
  }

  async createTaskUpdate(input: CreateTaskUpdateInput): Promise<Result<TaskUpdate>> {
    if (this.useTransactions) {
      return this.createTaskUpdateAtomic(input);
    }
    return this.createTaskUpdateSequential(input);
  }

  private async createTaskUpdateAtomic(input: CreateTaskUpdateInput): Promise<Result<TaskUpdate>> {
    try {
      return await runInTransaction(async (tx) => {
        const existing = await this.repos.taskUpdates.getByTaskAndDate(
          input.taskId,
          input.workDate,
          tx,
        );

        if (existing) {
          throw new TaskUpdateError("This task already has an update for today");
        }

        const update = await this.repos.taskUpdates.create({
          orgId: input.orgId,
          taskId: input.taskId,
          personId: input.personId,
          workDate: input.workDate,
          choice: input.choice,
          note: input.note ?? null,
          waitingOnType: input.waitingOnType ?? null,
          waitingOnPersonId: input.waitingOnPersonId ?? null,
        }, tx);

        await this.repos.tasks.updateState(input.taskId, {
          lastUpdateAt: input.workDate,
          lastUpdateNote: input.note ?? null,
        }, tx);

        // Starting work on a planned task activates it
        const task = await this.repos.tasks.getById(input.taskId, tx);
        const state = await this.repos.tasks.getState(input.taskId, tx);
        if (task && state?.status === "planned") {
          await this.repos.tasks.updateState(input.taskId, { status: "active" }, tx);
        }

        // Mark task as started on first meaningful action
        if (!task?.startedAt && input.choice !== "no_activity") {
          await this.repos.tasks.markStarted(input.taskId, tx);
          await this.repos.events.create({
            orgId: input.orgId,
            projectId: input.projectId,
            taskId: input.taskId,
            actorId: input.personId,
            eventType: "TASK_STARTED",
            payload: {},
          }, tx);
        }

        if (input.choice === "blocked") {
          await this.repos.tasks.updateState(input.taskId, {
            status: "blocked",
          }, tx);
          const blocker = await this.repos.blockers.create({
            orgId: input.orgId,
            projectId: input.projectId,
            taskId: input.taskId,
            openedBy: input.personId,
            description: input.note ?? "No details provided",
          }, tx);
          await this.repos.tasks.updateState(input.taskId, {
            openBlockerId: blocker.id,
          }, tx);

          await this.repos.events.create({
            orgId: input.orgId,
            projectId: input.projectId,
            taskId: input.taskId,
            actorId: input.personId,
            eventType: "BLOCKER_REPORTED",
            payload: { blockerId: blocker.id, description: input.note ?? null },
          }, tx);
        } else if (state?.status === "blocked") {
          // Moving forward clears the blocked state
          await this.repos.tasks.updateState(input.taskId, { status: "active" }, tx);
        }

        if (input.choice === "completed") {
          await this.repos.tasks.updateState(input.taskId, {
            status: "completed",
          }, tx);
          await this.repos.tasks.update(input.taskId, { completedAt: new Date() }, tx);

          const currentState = await this.repos.tasks.getState(input.taskId, tx);
          if (currentState?.openBlockerId) {
            await this.repos.blockers.resolve(currentState.openBlockerId, tx);
            await this.repos.tasks.updateState(input.taskId, { openBlockerId: null }, tx);
          }

          await this.repos.events.create({
            orgId: input.orgId,
            projectId: input.projectId,
            taskId: input.taskId,
            actorId: input.personId,
            eventType: "TASK_COMPLETED",
            payload: { updateId: update.id },
          }, tx);
        }

        await this.repos.events.create({
          orgId: input.orgId,
          projectId: input.projectId,
          taskId: input.taskId,
          actorId: input.personId,
          eventType: "TASK_UPDATE_CREATED",
          payload: { choice: input.choice, note: input.note ?? null },
        }, tx);

        return ok(update);
      });
    } catch (error) {
      if (error instanceof TaskUpdateError) {
        return err(error.message);
      }
      throw error;
    }
  }

  private async createTaskUpdateSequential(input: CreateTaskUpdateInput): Promise<Result<TaskUpdate>> {
    const existing = await this.repos.taskUpdates.getByTaskAndDate(
      input.taskId,
      input.workDate,
    );

    if (existing) {
      return err("This task already has an update for today");
    }

    const update = await this.repos.taskUpdates.create({
      orgId: input.orgId,
      taskId: input.taskId,
      personId: input.personId,
      workDate: input.workDate,
      choice: input.choice,
      note: input.note ?? null,
      waitingOnType: input.waitingOnType ?? null,
      waitingOnPersonId: input.waitingOnPersonId ?? null,
    });

    await this.repos.tasks.updateState(input.taskId, {
      lastUpdateAt: input.workDate,
      lastUpdateNote: input.note ?? null,
    });

    const task = await this.repos.tasks.getById(input.taskId);
    const state = await this.repos.tasks.getState(input.taskId);
    if (task && state?.status === "planned") {
      await this.repos.tasks.updateState(input.taskId, { status: "active" });
    }

    if (!task?.startedAt && input.choice !== "no_activity") {
      await this.repos.tasks.markStarted(input.taskId);
      await this.repos.events.create({
        orgId: input.orgId,
        projectId: input.projectId,
        taskId: input.taskId,
        actorId: input.personId,
        eventType: "TASK_STARTED",
        payload: {},
      });
    }

    if (input.choice === "blocked") {
      await this.repos.tasks.updateState(input.taskId, {
        status: "blocked",
      });
      const blocker = await this.repos.blockers.create({
        orgId: input.orgId,
        projectId: input.projectId,
        taskId: input.taskId,
        openedBy: input.personId,
        description: input.note ?? "No details provided",
      });
      await this.repos.tasks.updateState(input.taskId, {
        openBlockerId: blocker.id,
      });

      await this.repos.events.create({
        orgId: input.orgId,
        projectId: input.projectId,
        taskId: input.taskId,
        actorId: input.personId,
        eventType: "BLOCKER_REPORTED",
        payload: { blockerId: blocker.id, description: input.note ?? null },
      });
    } else if (state?.status === "blocked") {
      await this.repos.tasks.updateState(input.taskId, { status: "active" });
    }

    if (input.choice === "completed") {
      await this.repos.tasks.updateState(input.taskId, {
        status: "completed",
      });
      await this.repos.tasks.update(input.taskId, { completedAt: new Date() });

      const currentState = await this.repos.tasks.getState(input.taskId);
      if (currentState?.openBlockerId) {
        await this.repos.blockers.resolve(currentState.openBlockerId);
        await this.repos.tasks.updateState(input.taskId, { openBlockerId: null });
      }

      await this.repos.events.create({
        orgId: input.orgId,
        projectId: input.projectId,
        taskId: input.taskId,
        actorId: input.personId,
        eventType: "TASK_COMPLETED",
        payload: { updateId: update.id },
      });
    }

    await this.repos.events.create({
      orgId: input.orgId,
      projectId: input.projectId,
      taskId: input.taskId,
      actorId: input.personId,
      eventType: "TASK_UPDATE_CREATED",
      payload: { choice: input.choice, note: input.note ?? null },
    });

    return ok(update);
  }

  async checkDayCloseEligibility(
    personId: string,
    orgId: string,
    timezone: string,
    now: Date = new Date(),
  ): Promise<DayCloseStatus> {
    const workDate = getWorkDate(timezone, now);
    const currentWeekStart = getWeekStart(timezone, now);

    // Lazy activation: planned tasks whose week has arrived become active
    await this.repos.tasks.activateDueForAssignee(personId, currentWeekStart);

    const personTasks = await this.repos.tasks.getByAssignee(personId);

    // Tasks currently in QA are no longer the assignee's active work, so they
    // should not block day close. Changes requested returns them to active work.
    const qaTasks = await this.repos.qaTasks.getByOrg(orgId);
    const personTaskIds = new Set(personTasks.map((t) => t.id));
    const inQaTaskIds = new Set(
      qaTasks
        .filter((q) => personTaskIds.has(q.sourceTaskId) && (q.status === "pending" || q.status === "in_progress"))
        .map((q) => q.sourceTaskId),
    );

    const eligibleTasks = personTasks.filter((task) => {
      if (!task.requiresDailyUpdate) return false;
      if (task.plannedWeek && task.plannedWeek > currentWeekStart) return false;
      if (inQaTaskIds.has(task.id)) return false;
      return true;
    });

    if (eligibleTasks.length === 0) {
      return { canClose: true, missingUpdates: [], totalRequired: 0, completed: 0 };
    }

    const states = await this.repos.tasks.getStatesByTaskIds(eligibleTasks.map((t) => t.id));

    const activeTasks = eligibleTasks.filter((task) => {
      const status = states.get(task.id)?.status ?? "active";
      return status !== "completed" && status !== "cancelled" && status !== "planned";
    });

    if (activeTasks.length === 0) {
      return { canClose: true, missingUpdates: [], totalRequired: 0, completed: 0 };
    }

    const updates = await this.repos.taskUpdates.getByTaskIdsAndDate(
      activeTasks.map((t) => t.id),
      workDate,
    );
    const updatedTaskIds = new Set(updates.map((u) => u.taskId));

    const missingUpdates: DayCloseStatus["missingUpdates"] = [];
    let totalRequired = 0;
    let completed = 0;

    for (const task of activeTasks) {
      totalRequired++;
      if (updatedTaskIds.has(task.id)) {
        completed++;
      } else {
        missingUpdates.push({
          taskId: task.id,
          title: task.title,
          projectId: task.projectId,
        });
      }
    }

    return {
      canClose: missingUpdates.length === 0,
      missingUpdates,
      totalRequired,
      completed,
    };
  }

  async closeDay(
    personId: string,
    orgId: string,
    timezone: string,
    now: Date = new Date(),
  ): Promise<Result<{ closed: boolean }>> {
    const status = await this.checkDayCloseEligibility(personId, orgId, timezone, now);
    if (!status.canClose) {
      return err(
        `Cannot close day. ${status.missingUpdates.length} task${status.missingUpdates.length === 1 ? "" : "s"} still need${status.missingUpdates.length === 1 ? "s" : ""} an update.`,
      );
    }

    try {
      await this.repos.events.create({
        orgId,
        projectId: null,
        taskId: null,
        actorId: personId,
        eventType: "DAY_CLOSED",
        payload: {
          totalTasks: status.totalRequired,
          completed: status.completed,
        },
      });
      return ok({ closed: true });
    } catch {
      return err("Failed to close day. Please try again.");
    }
  }

  async confirmCommitment(input: ConfirmCommitmentInput): Promise<Result<{ id: string }>> {
    try {
      const commitment = await this.repos.commitments.create({
        orgId: input.orgId,
        projectId: input.projectId,
        taskId: input.taskId ?? null,
        ownerId: input.ownerId,
        text: input.text,
        dueAt: input.dueAt ?? null,
        sourceMessageId: input.sourceMessageId ?? null,
        status: "open",
        confirmedByHuman: true,
      });

      await this.repos.events.create({
        orgId: input.orgId,
        projectId: input.projectId,
        taskId: input.taskId ?? null,
        actorId: input.ownerId,
        eventType: "COMMITMENT_CREATED",
        payload: { commitmentId: commitment.id, text: input.text },
      });

      return ok({ id: commitment.id });
    } catch {
      return err("Failed to create commitment. Please try again.");
    }
  }
}

class TaskUpdateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TaskUpdateError";
  }
}
