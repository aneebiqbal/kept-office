import { describe, it, expect } from "vitest";
import { ApplicationService, type Repositories } from "@/application/services";
import { TaskService } from "@/application/task-service";
import { MockOrganizationRepository } from "@/infrastructure/repositories/mock/organization";
import { MockPersonRepository } from "@/infrastructure/repositories/mock/person";
import { MockProjectRepository } from "@/infrastructure/repositories/mock/project";
import { MockTaskRepository } from "@/infrastructure/repositories/mock/task";
import { MockTaskUpdateRepository } from "@/infrastructure/repositories/mock/task-update";
import { MockBlockerRepository } from "@/infrastructure/repositories/mock/blocker";
import { MockCommitmentRepository } from "@/infrastructure/repositories/mock/commitment";
import { MockMessageRepository } from "@/infrastructure/repositories/mock/message";
import { MockEventRepository } from "@/infrastructure/repositories/mock/event";
import { MockNotificationRepository } from "@/infrastructure/repositories/mock/notification";
import { MockClientRepository } from "@/infrastructure/repositories/mock/client";
import { MockWeeklyPlanRepository } from "@/infrastructure/repositories/mock/weekly-plan";
import { MockProjectAssignmentRepository } from "@/infrastructure/repositories/mock/project-assignment";
import { MockTaskContextLinkRepository } from "@/infrastructure/repositories/mock/task-context-link";
import { MockKnowledgeRepository } from "@/infrastructure/repositories/mock/knowledge";
import { MockOrganizationAiRepository } from "@/infrastructure/repositories/mock/organization-ai";
import { MockGitHubRepository } from "@/infrastructure/repositories/mock/github";
import { MockKnowledgeMaintenanceRepository } from "@/infrastructure/repositories/mock/knowledge-maintenance";
import { MockWorkSessionRepository } from "@/infrastructure/repositories/mock/work-session";
import { MockTaskAttachmentRepository } from "@/infrastructure/repositories/mock/task-attachment";
import { MockQATaskRepository } from "@/infrastructure/repositories/mock/qa-task";
import { MockQATaskAttachmentRepository } from "@/infrastructure/repositories/mock/qa-task-attachment";
import { MockTeamRepository, MockTeamMemberRepository } from "@/infrastructure/repositories/mock/team";
import { MockOrganizationInviteRepository } from "@/infrastructure/repositories/mock/invite";
import { MockBreakSessionRepository } from "@/infrastructure/repositories/mock/break";
import { SEED_ORG_ID, SEED_PERSON_HASSAN, SEED_PERSON_MAZAR, SEED_PROJECT_RELAY, SEED_PROJECT_NUHERBS } from "@/mocks/seeds/seed-ids";

function expectOk<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(`Expected ok result, got: ${result.error}`);
  return result.value;
}

function createTestSetup(): { repos: Repositories; taskService: TaskService; appService: ApplicationService } {
  const repos: Repositories = {
    organizations: new MockOrganizationRepository(),
    people: new MockPersonRepository(),
    clients: new MockClientRepository(),
    projects: new MockProjectRepository(),
    tasks: new MockTaskRepository(),
    taskUpdates: new MockTaskUpdateRepository(),
    weeklyPlans: new MockWeeklyPlanRepository(),
    projectAssignments: new MockProjectAssignmentRepository(),
    taskContextLinks: new MockTaskContextLinkRepository(),
    knowledge: new MockKnowledgeRepository(),

    organizationAi: new MockOrganizationAiRepository(),
    github: new MockGitHubRepository(),
    knowledgeMaintenance: new MockKnowledgeMaintenanceRepository(),
    blockers: new MockBlockerRepository(),
    commitments: new MockCommitmentRepository(),
    messages: new MockMessageRepository(),
    events: new MockEventRepository(),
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
  return {
    repos,
    taskService: new TaskService(repos),
    appService: new ApplicationService(repos),
  };
}

describe("TaskService — create and assign", () => {
  it("creates a task with the minimum: project, developer, title", async () => {
    const { taskService } = createTestSetup();
    const result = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_HASSAN,
      title: "Complete authentication module",
    });
    expect(result.ok).toBe(true);
    const task = expectOk(result);
    expect(task.title).toBe("Complete authentication module");
    expect(task.source).toBe("manual");
  });

  it("rejects tasks for projects outside the org", async () => {
    const { taskService } = createTestSetup();
    const result = await taskService.createTask({
      orgId: "00000000-0000-0000-0000-000000009999",
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_HASSAN,
      title: "Cross-org task",
    });
    expect(result.ok).toBe(false);
  });

  it("rejects unknown assignees", async () => {
    const { taskService } = createTestSetup();
    const result = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: "00000000-0000-0000-0000-000000009999",
      createdBy: SEED_PERSON_HASSAN,
      title: "Ghost task",
    });
    expect(result.ok).toBe(false);
  });

  it("planned tasks for future weeks start as planned, not active", async () => {
    const { taskService, repos } = createTestSetup();
    const result = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_HASSAN,
      title: "Next week work",
      plannedWeek: "2099-01-03",
    });
    expect(result.ok).toBe(true);
    expect((await repos.tasks.getState(expectOk(result).id))?.status).toBe("planned");
  });
});

describe("TaskService — reassignment", () => {
  it("reassigns a task from one developer to another", async () => {
    const { taskService, repos } = createTestSetup();
    const created = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_HASSAN,
      title: "Reassign me",
    });
    expect(created.ok).toBe(true);

    const reassigned = await taskService.reassignTask(
      SEED_ORG_ID, expectOk(created).id, SEED_PERSON_MAZAR, SEED_PERSON_HASSAN,
    );
    expect(reassigned.ok).toBe(true);
    expect(expectOk(reassigned).assignedTo).toBe(SEED_PERSON_MAZAR);

    const events = await repos.events.getByProject(SEED_PROJECT_RELAY, 20);
    expect(events.some((e) => e.eventType === "TASK_REASSIGNED")).toBe(true);
  });
});

describe("TaskService — complete and cancel", () => {
  it("completes a task and stamps completedAt", async () => {
    const { taskService, repos } = createTestSetup();
    const created = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_HASSAN,
      title: "Finish me",
    });
    const completed = await taskService.completeTask(SEED_ORG_ID, expectOk(created).id, SEED_PERSON_HASSAN);
    expect(completed.ok).toBe(true);
    expect(expectOk(completed).completedAt).toBeTruthy();
    expect((await repos.tasks.getState(expectOk(created).id))?.status).toBe("completed");
  });

  it("cancels a task", async () => {
    const { taskService, repos } = createTestSetup();
    const created = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_HASSAN,
      title: "Cancel me",
    });
    const cancelled = await taskService.cancelTask(SEED_ORG_ID, expectOk(created).id, SEED_PERSON_HASSAN);
    expect(cancelled.ok).toBe(true);
    expect((await repos.tasks.getState(expectOk(created).id))?.status).toBe("cancelled");
  });
});

describe("TaskService — bulk archive of imported junk", () => {
  it("archives all import-sourced tasks without touching knowledge or manual tasks", async () => {
    const { taskService, repos } = createTestSetup();

    // Simulate the old importer's junk
    const junk1 = await taskService.createTask({
      orgId: SEED_ORG_ID, projectId: SEED_PROJECT_NUHERBS,
      assignedTo: SEED_PERSON_MAZAR, createdBy: SEED_PERSON_HASSAN,
      title: "Platform, stack, and hosting choices below are BP's recommendation",
      source: "import",
    });
    const junk2 = await taskService.createTask({
      orgId: SEED_ORG_ID, projectId: SEED_PROJECT_NUHERBS,
      assignedTo: SEED_PERSON_MAZAR, createdBy: SEED_PERSON_HASSAN,
      title: "When a full local suite run shows unexpected failures, don't panic",
      source: "import",
    });
    const realTask = await taskService.createTask({
      orgId: SEED_ORG_ID, projectId: SEED_PROJECT_NUHERBS,
      assignedTo: SEED_PERSON_MAZAR, createdBy: SEED_PERSON_HASSAN,
      title: "Complete Kingdee invoice integration",
      source: "manual",
    });
    expect(junk1.ok).toBe(true);
    expect(junk2.ok).toBe(true);
    expect(realTask.ok).toBe(true);

    const knowledgeBefore = await repos.knowledge.getByProject(SEED_PROJECT_NUHERBS);
    const result = await taskService.archiveImportedTasks(SEED_ORG_ID, SEED_PROJECT_NUHERBS, SEED_PERSON_HASSAN);
    expect(result.ok).toBe(true);
    expect(expectOk(result).archived).toBe(2);

    expect((await repos.tasks.getState(expectOk(junk1).id))?.status).toBe("cancelled");
    expect((await repos.tasks.getState(expectOk(junk2).id))?.status).toBe("cancelled");
    expect((await repos.tasks.getState(expectOk(realTask).id))?.status).toBe("active");

    const knowledgeAfter = await repos.knowledge.getByProject(SEED_PROJECT_NUHERBS);
    expect(knowledgeAfter).toHaveLength(knowledgeBefore.length);
  });
});

describe("TaskService — link client message to task", () => {
  it("attaches a client message as a context reference", async () => {
    const { taskService, repos } = createTestSetup();
    const created = await taskService.createTask({
      orgId: SEED_ORG_ID, projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN, createdBy: SEED_PERSON_HASSAN,
      title: "Complete authentication module",
    });

    const result = await taskService.linkClientMessage(
      SEED_ORG_ID, expectOk(created).id, "msg-relay-scoring-question", SEED_PERSON_HASSAN,
    );
    expect(result.ok).toBe(true);

    const links = await repos.taskContextLinks.getByTask(expectOk(created).id);
    expect(links).toHaveLength(1);
    expect(links[0].kind).toBe("client_message");

    const events = await repos.events.getByProject(SEED_PROJECT_RELAY, 20);
    expect(events.some((e) => e.eventType === "CLIENT_MESSAGE_LINKED_TO_TASK")).toBe(true);
  });

  it("does not duplicate an existing link", async () => {
    const { taskService, repos } = createTestSetup();
    await taskService.linkClientMessage(SEED_ORG_ID, "task-relay-scoring", "msg-relay-scoring-question", SEED_PERSON_HASSAN);
    await taskService.linkClientMessage(SEED_ORG_ID, "task-relay-scoring", "msg-relay-scoring-question", SEED_PERSON_HASSAN);
    const links = await repos.taskContextLinks.getByTask("task-relay-scoring");
    expect(links).toHaveLength(1);
  });
});
