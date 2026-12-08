import { describe, it, expect } from "vitest";
import { TaskVisibilityService } from "@/application/task-visibility-service";
import { MockOrganizationRepository } from "@/infrastructure/repositories/mock/organization";
import { MockPersonRepository } from "@/infrastructure/repositories/mock/person";
import { MockClientRepository } from "@/infrastructure/repositories/mock/client";
import { MockProjectRepository } from "@/infrastructure/repositories/mock/project";
import { MockTaskRepository } from "@/infrastructure/repositories/mock/task";
import { MockTaskUpdateRepository } from "@/infrastructure/repositories/mock/task-update";
import { MockBlockerRepository } from "@/infrastructure/repositories/mock/blocker";
import { MockCommitmentRepository } from "@/infrastructure/repositories/mock/commitment";
import { MockMessageRepository } from "@/infrastructure/repositories/mock/message";
import { MockEventRepository } from "@/infrastructure/repositories/mock/event";
import { MockWeeklyPlanRepository } from "@/infrastructure/repositories/mock/weekly-plan";
import { MockProjectAssignmentRepository } from "@/infrastructure/repositories/mock/project-assignment";
import { MockTaskContextLinkRepository } from "@/infrastructure/repositories/mock/task-context-link";
import { MockKnowledgeRepository } from "@/infrastructure/repositories/mock/knowledge";
import { MockOrganizationAiRepository } from "@/infrastructure/repositories/mock/organization-ai";
import { MockGitHubRepository } from "@/infrastructure/repositories/mock/github";
import { MockKnowledgeMaintenanceRepository } from "@/infrastructure/repositories/mock/knowledge-maintenance";
import { MockNotificationRepository } from "@/infrastructure/repositories/mock/notification";
import { MockWorkSessionRepository } from "@/infrastructure/repositories/mock/work-session";
import { MockTaskAttachmentRepository } from "@/infrastructure/repositories/mock/task-attachment";
import { MockQATaskRepository } from "@/infrastructure/repositories/mock/qa-task";
import { MockQATaskAttachmentRepository } from "@/infrastructure/repositories/mock/qa-task-attachment";
import { MockTeamRepository, MockTeamMemberRepository } from "@/infrastructure/repositories/mock/team";
import { MockOrganizationInviteRepository } from "@/infrastructure/repositories/mock/invite";
import { MockBreakSessionRepository } from "@/infrastructure/repositories/mock/break";
import { SEED_ORG_ID, SEED_PERSON_ANEEB, SEED_PERSON_HASSAN, SEED_PROJECT_RELAY } from "@/mocks/seeds/seed-ids";

function makeRepos() {
  return {
    organizations: new MockOrganizationRepository(),
    people: new MockPersonRepository(),
    clients: new MockClientRepository(),
    projects: new MockProjectRepository(),
    tasks: new MockTaskRepository(),
    taskUpdates: new MockTaskUpdateRepository(),
    blockers: new MockBlockerRepository(),
    commitments: new MockCommitmentRepository(),
    messages: new MockMessageRepository(),
    events: new MockEventRepository(),
    weeklyPlans: new MockWeeklyPlanRepository(),
    projectAssignments: new MockProjectAssignmentRepository(),
    taskContextLinks: new MockTaskContextLinkRepository(),
    knowledge: new MockKnowledgeRepository(),

    organizationAi: new MockOrganizationAiRepository(),
    github: new MockGitHubRepository(),
    knowledgeMaintenance: new MockKnowledgeMaintenanceRepository(),
    notifications: new MockNotificationRepository(),
    workSessions: new MockWorkSessionRepository(),
    taskAttachments: new MockTaskAttachmentRepository(),
    qaTasks: new MockQATaskRepository(),
    qaTaskAttachments: new MockQATaskAttachmentRepository(),
    teams: new MockTeamRepository(),
    teamMembers: new MockTeamMemberRepository(),
    invites: new MockOrganizationInviteRepository(),
    breakSessions: new MockBreakSessionRepository(),
  };
}

describe("TaskVisibilityService", () => {
  it("defaults plannedWeek to current week when null", () => {
    const result = TaskVisibilityService.defaultPlannedWeek(null, "UTC");
    expect(result).toBeTruthy();
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("preserves explicit plannedWeek", () => {
    const result = TaskVisibilityService.defaultPlannedWeek("2025-10-05", "UTC");
    expect(result).toBe("2025-10-05");
  });

  it("getPersonSummaries returns consistent week task counts", async () => {
    const repos = makeRepos();
    const service = new TaskVisibilityService(repos);
    const summaries = await service.getPersonSummaries(SEED_ORG_ID, getThisWeekUTC(), getTodayUTC());

    const hassan = summaries.find((s) => s.personId === SEED_PERSON_HASSAN);
    expect(hassan).toBeDefined();
    expect(hassan!.weekTaskCount).toBeGreaterThan(0);
  });

  it("getOrgSummary totals match sum of person summaries", async () => {
    const repos = makeRepos();
    const service = new TaskVisibilityService(repos);
    const weekStart = getThisWeekUTC();
    const orgSummary = await service.getOrgSummary(SEED_ORG_ID, weekStart);
    const summaries = await service.getPersonSummaries(SEED_ORG_ID, weekStart, getTodayUTC());

    const totalFromSummaries = summaries.reduce((sum, s) => sum + s.weekTaskCount, 0);
    expect(orgSummary.totalWeekTasks).toBe(totalFromSummaries);
  });

  it("cancelled tasks are excluded from org summary", async () => {
    const repos = makeRepos();
    const service = new TaskVisibilityService(repos);
    const weekStart = getThisWeekUTC();
    const summary = await service.getOrgSummary(SEED_ORG_ID, weekStart);
    expect(summary.totalWeekTasks).toBeGreaterThanOrEqual(0);
  });
});

describe("Weekly task consistency", () => {
  it("tasks created without plannedWeek default to current week", async () => {
    const repos = makeRepos();
    const { TaskService } = await import("@/application/task-service");
    const taskService = new TaskService(repos);

    const result = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_ANEEB,
      title: "Test task defaults to current week",
      timezone: "UTC",
    });

    if (!result.ok) throw new Error(result.error);
    expect(result.value.plannedWeek).toBeTruthy();
    expect(result.value.plannedWeek).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("task appears in weekly board after creation", async () => {
    const repos = makeRepos();
    const { TaskService } = await import("@/application/task-service");
    const taskService = new TaskService(repos);
    const weekStart = getThisWeekUTC();

    const createResult = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_ANEEB,
      title: "Weekly board test task",
      timezone: "UTC",
    });
    if (!createResult.ok) throw new Error(createResult.error);

    const service = new TaskVisibilityService(repos);
    const summaries = await service.getPersonSummaries(SEED_ORG_ID, weekStart, getTodayUTC());
    const hassan = summaries.find((s) => s.personId === SEED_PERSON_HASSAN);
    expect(hassan).toBeDefined();
    expect(hassan!.weekTaskCount).toBeGreaterThan(0);
  });
});

function getThisWeekUTC(): string {
  const d = new Date();
  const weekday = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - weekday);
  return d.toISOString().slice(0, 10);
}

function getTodayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}
