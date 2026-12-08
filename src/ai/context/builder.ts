import type { AuthContext } from "@/infrastructure/auth/context";
import type { ProjectRepository } from "@/infrastructure/repositories/contracts/project";
import type { TaskRepository } from "@/infrastructure/repositories/contracts/task";
import type { CommitmentRepository } from "@/infrastructure/repositories/contracts/commitment";
import type { EventRepository } from "@/infrastructure/repositories/contracts/event";

export class AIContextAuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AIContextAuthorizationError";
  }
}

export interface ReplyContext {
  projectFacts: string[];
  openCommitments: string[];
  recentEvents: string[];
  activeTasks: string[];
  contextSources: string[];
}

export interface ClaimSafetyContext {
  projectFacts: string[];
  openCommitments: string[];
  recentEvents: string[];
  contextSources: string[];
}

export interface DayCloseContext {
  taskTitle: string;
  lastUpdateNote: string | null;
  githubEvents: string[];
  contextSources: string[];
}

export class ProjectAIContextService {
  private projectRepo: ProjectRepository;
  private taskRepo: TaskRepository;
  private commitmentRepo: CommitmentRepository;
  private eventRepo: EventRepository;

  constructor(deps: {
    projectRepo: ProjectRepository;
    taskRepo: TaskRepository;
    commitmentRepo: CommitmentRepository;
    eventRepo: EventRepository;
  }) {
    this.projectRepo = deps.projectRepo;
    this.taskRepo = deps.taskRepo;
    this.commitmentRepo = deps.commitmentRepo;
    this.eventRepo = deps.eventRepo;
  }

  async getReplyContext(
    auth: AuthContext,
    projectId: string,
  ): Promise<ReplyContext> {
    const project = await this.projectRepo.getById(projectId);
    if (!project) {
      throw new AIContextAuthorizationError("Project not found");
    }
    if (project.orgId !== auth.organization.id) {
      throw new AIContextAuthorizationError("Access denied");
    }

    const facts = await this.projectRepo.getFacts(projectId);
    const commitments = await this.commitmentRepo.getOpenByProject(projectId);
    const events = await this.eventRepo.getByProject(projectId, 10);
    const activeTasks = await this.getActiveTaskTitles(projectId);

    return {
      projectFacts: facts.map((f) => f.fact),
      openCommitments: commitments.map((c) => c.text),
      recentEvents: events.map((e) => formatEvent(e)),
      activeTasks,
      contextSources: [
        `facts:${facts.length}`,
        `commitments:${commitments.length}`,
        `events:${events.length}`,
        `active_tasks:${activeTasks.length}`,
      ],
    };
  }

  async getClaimSafetyContext(
    auth: AuthContext,
    projectId: string,
  ): Promise<ClaimSafetyContext> {
    const project = await this.projectRepo.getById(projectId);
    if (!project) {
      throw new AIContextAuthorizationError("Project not found");
    }
    if (project.orgId !== auth.organization.id) {
      throw new AIContextAuthorizationError("Access denied");
    }

    const facts = await this.projectRepo.getFacts(projectId);
    const commitments = await this.commitmentRepo.getOpenByProject(projectId);
    const events = await this.eventRepo.getByProject(projectId, 10);

    return {
      projectFacts: facts.map((f) => f.fact),
      openCommitments: commitments.map((c) => c.text),
      recentEvents: events.map((e) => formatEvent(e)),
      contextSources: [`facts:${facts.length}`, `commitments:${commitments.length}`, `events:${events.length}`],
    };
  }

  async getDayCloseContext(
    auth: AuthContext,
    projectId: string,
    taskId: string,
  ): Promise<DayCloseContext> {
    const project = await this.projectRepo.getById(projectId);
    if (!project) {
      throw new AIContextAuthorizationError("Project not found");
    }
    if (project.orgId !== auth.organization.id) {
      throw new AIContextAuthorizationError("Access denied");
    }

    const task = await this.taskRepo.getById(taskId);
    if (!task || task.projectId !== projectId) {
      return { taskTitle: "", lastUpdateNote: null, githubEvents: [], contextSources: [] };
    }

    const state = await this.taskRepo.getState(taskId);
    const events = await this.eventRepo.getByProject(projectId, 10);
    const githubEvents = events
      .filter((e) => e.eventType.startsWith("GITHUB_"))
      .map((e) => formatEvent(e));

    return {
      taskTitle: task.title,
      lastUpdateNote: state?.lastUpdateNote ?? null,
      githubEvents,
      contextSources: [`events:${githubEvents.length}`],
    };
  }

  private async getActiveTaskTitles(projectId: string): Promise<string[]> {
    const tasks = await this.taskRepo.getByProjectId(projectId);
    if (tasks.length === 0) return [];
    const states = await this.taskRepo.getStatesByTaskIds(tasks.map((t) => t.id));
    const titles: string[] = [];
    for (const task of tasks) {
      const status = states.get(task.id)?.status ?? "active";
      if (status === "active" || status === "blocked" || status === "planned") {
        titles.push(`${task.title} (${status})`);
      }
    }
    return titles;
  }
}

interface FormattableEvent {
  eventType: string;
  payload: Record<string, unknown>;
}

function formatEvent(event: FormattableEvent): string {
  const { eventType, payload } = event;
  switch (eventType) {
    case "GITHUB_PR_OPENED":
      return `PR #${payload.pr_number ?? "?"} opened: ${payload.pr_title ?? ""}`;
    case "GITHUB_PR_MERGED":
      return `PR #${payload.pr_number ?? "?"} merged: ${payload.pr_title ?? ""}`;
    case "GITHUB_COMMITS_PUSHED":
      return `${payload.commit_count ?? "?"} commits pushed to ${payload.branch ?? "?"}`;
    case "TASK_UPDATE_CREATED":
    case "CHECKPOINT_CREATED":
      return `Task update: ${payload.choice ?? ""} - ${payload.note ?? ""}`;
    case "TASK_CREATED":
      return `Task created: ${payload.title ?? ""}`;
    case "TASK_COMPLETED":
    case "RESPONSIBILITY_COMPLETED":
      return `Task completed: ${payload.title ?? ""}`;
    case "TASK_REASSIGNED":
      return `Task reassigned to ${payload.to ?? ""}`;
    case "BLOCKER_REPORTED":
      return `Blocker: ${payload.description ?? ""}`;
    case "BLOCKER_RESOLVED":
      return `Blocker resolved: ${payload.description ?? ""}`;
    case "COMMITMENT_CREATED":
      return `Commitment: ${payload.text ?? ""}`;
    case "DAY_CLOSED":
      return "Day closed";
    case "WEEKLY_PLAN_PUBLISHED":
      return `Weekly plan published for week of ${payload.weekStart ?? ""}`;
    default:
      return eventType;
  }
}
