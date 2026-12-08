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
import { getWorkDate, getWeekStart, greeting, addWeeks } from "@/lib/dates";
import { SEED_ORG_ID, SEED_PERSON_HASSAN, SEED_PERSON_MAZAR, SEED_PROJECT_RELAY, SEED_PROJECT_UVEL } from "@/mocks/seeds/seed-ids";

function expectOk<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(`Expected ok result, got: ${result.error}`);
  return result.value;
}

function createTestRepositories(): Repositories {
  return {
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
}

describe("timezone work-date calculation", () => {
  it("returns Asia/Karachi date correctly", () => {
    const karachiMorning = new Date("2025-09-18T04:00:00Z");
    expect(getWorkDate("Asia/Karachi", karachiMorning)).toBe("2025-09-18");
  });

  it("handles date boundary correctly", () => {
    const lateNight = new Date("2025-09-18T20:00:00Z");
    expect(getWorkDate("Asia/Karachi", lateNight)).toBe("2025-09-19");
  });

  it("returns UTC date for UTC timezone", () => {
    const date = new Date("2025-09-18T10:00:00Z");
    expect(getWorkDate("UTC", date)).toBe("2025-09-18");
  });
});

describe("week start calculation (Sunday-based)", () => {
  it("returns the Sunday of the current week", () => {
    // 2025-09-18 is a Thursday; week start should be 2025-09-14 (Sunday)
    expect(getWeekStart("UTC", new Date("2025-09-18T10:00:00Z"))).toBe("2025-09-14");
  });

  it("returns same day when it is Sunday", () => {
    expect(getWeekStart("UTC", new Date("2025-09-14T10:00:00Z"))).toBe("2025-09-14");
  });

  it("shifts weeks correctly", () => {
    expect(addWeeks("2025-09-14", 1)).toBe("2025-09-21");
    expect(addWeeks("2025-09-14", -1)).toBe("2025-09-07");
  });
});

describe("greeting by time", () => {
  it("returns morning greeting before noon", () => {
    const morning = new Date("2025-09-18T06:00:00Z");
    expect(greeting("Asia/Karachi", morning)).toBe("Good morning");
  });

  it("returns afternoon greeting between 12-17", () => {
    const afternoon = new Date("2025-09-18T10:00:00Z");
    expect(greeting("Asia/Karachi", afternoon)).toBe("Good afternoon");
  });

  it("returns evening greeting after 17", () => {
    const evening = new Date("2025-09-18T14:00:00Z");
    expect(greeting("Asia/Karachi", evening)).toBe("Good evening");
  });
});

describe("Day Close business rule (tasks)", () => {
  it("prevents day close when active tasks lack updates", async () => {
    const repos = createTestRepositories();
    const service = new ApplicationService(repos);

    const status = await service.checkDayCloseEligibility(
      SEED_PERSON_HASSAN,
      SEED_ORG_ID,
      "UTC",
      new Date("2025-09-18T10:00:00Z"),
    );

    expect(status.canClose).toBe(false);
    expect(status.missingUpdates.length).toBeGreaterThan(0);
  });

  it("allows day close when all required tasks are updated", async () => {
    const repos = createTestRepositories();
    const service = new ApplicationService(repos);

    const personTasks = await repos.tasks.getByAssignee(SEED_PERSON_HASSAN);
    const weekStart = getWeekStart("UTC", new Date("2025-09-18T10:00:00Z"));
    const workDate = "2025-09-18";

    for (const task of personTasks) {
      const state = await repos.tasks.getState(task.id);
      const status = state?.status ?? "active";
      if (status !== "active" && status !== "blocked") continue;
      if (!task.requiresDailyUpdate) continue;
      if (task.plannedWeek && task.plannedWeek > weekStart) continue;
      await repos.taskUpdates.create({
        orgId: SEED_ORG_ID,
        taskId: task.id,
        personId: SEED_PERSON_HASSAN,
        workDate,
        choice: "progress",
        note: "done",
      });
    }

    const result = await service.checkDayCloseEligibility(
      SEED_PERSON_HASSAN,
      SEED_ORG_ID,
      "UTC",
      new Date("2025-09-18T10:00:00Z"),
    );

    expect(result.canClose).toBe(true);
    expect(result.missingUpdates).toHaveLength(0);
  });

  it("does not require updates for tasks planned in a future week", async () => {
    const repos = createTestRepositories();
    const service = new ApplicationService(repos);
    const taskService = new TaskService(repos);

    const created = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_HASSAN,
      title: "Future work",
      plannedWeek: "2099-01-03",
    });
    expect(created.ok).toBe(true);
    expect((await repos.tasks.getState(expectOk(created).id))?.status).toBe("planned");

    const status = await service.checkDayCloseEligibility(
      SEED_PERSON_HASSAN,
      SEED_ORG_ID,
      "UTC",
      new Date("2025-09-18T10:00:00Z"),
    );
    expect(status.missingUpdates.find((m) => m.taskId === expectOk(created).id)).toBeUndefined();
  });

  it("does not require updates for tasks with requiresDailyUpdate=false", async () => {
    const repos = createTestRepositories();
    const service = new ApplicationService(repos);
    const taskService = new TaskService(repos);

    const created = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_HASSAN,
      title: "Quiet task",
      requiresDailyUpdate: false,
    });
    expect(created.ok).toBe(true);

    const status = await service.checkDayCloseEligibility(
      SEED_PERSON_HASSAN,
      SEED_ORG_ID,
      "UTC",
      new Date("2025-09-18T10:00:00Z"),
    );
    expect(status.missingUpdates.find((m) => m.taskId === expectOk(created).id)).toBeUndefined();
  });

  it("does not require updates for tasks currently in QA", async () => {
    const repos = createTestRepositories();
    const service = new ApplicationService(repos);
    const taskService = new TaskService(repos);

    const created = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_HASSAN,
      title: "Task in QA",
      plannedWeek: "2025-09-14",
      requiresDailyUpdate: true,
    });
    expect(created.ok).toBe(true);
    const taskId = expectOk(created).id;

    await repos.qaTasks.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      sourceTaskId: taskId,
      createdBy: SEED_PERSON_HASSAN,
      assignedTo: SEED_PERSON_MAZAR,
      message: "Testing in progress",
    });

    const status = await service.checkDayCloseEligibility(
      SEED_PERSON_HASSAN,
      SEED_ORG_ID,
      "UTC",
      new Date("2025-09-18T10:00:00Z"),
    );
    expect(status.missingUpdates.find((m) => m.taskId === taskId)).toBeUndefined();
  });

  it("requires updates again once QA changes are requested", async () => {
    const repos = createTestRepositories();
    const service = new ApplicationService(repos);
    const taskService = new TaskService(repos);

    const created = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_HASSAN,
      title: "Task sent back from QA",
      plannedWeek: "2025-09-14",
      requiresDailyUpdate: true,
    });
    expect(created.ok).toBe(true);
    const taskId = expectOk(created).id;

    const qaTask = await repos.qaTasks.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      sourceTaskId: taskId,
      createdBy: SEED_PERSON_HASSAN,
      assignedTo: SEED_PERSON_MAZAR,
      message: "Testing in progress",
    });
    await repos.qaTasks.updateStatus(qaTask.id, "changes_requested");

    const status = await service.checkDayCloseEligibility(
      SEED_PERSON_HASSAN,
      SEED_ORG_ID,
      "UTC",
      new Date("2025-09-18T10:00:00Z"),
    );
    expect(status.missingUpdates.find((m) => m.taskId === taskId)).toBeDefined();
  });

  it("lazily activates planned tasks whose week has arrived", async () => {
    const repos = createTestRepositories();
    const service = new ApplicationService(repos);
    const taskService = new TaskService(repos);

    // Create a task planned for "this week" but forced into planned status (draft plan)
    const thisWeek = getWeekStart("UTC", new Date("2025-09-18T10:00:00Z"));
    const created = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_HASSAN,
      title: "This week's planned work",
      plannedWeek: thisWeek,
      forcePlanned: true,
    });
    expect(created.ok).toBe(true);
    expect((await repos.tasks.getState(expectOk(created).id))?.status).toBe("planned");

    // Eligibility check promotes it to active (week arrived)
    const status = await service.checkDayCloseEligibility(
      SEED_PERSON_HASSAN,
      SEED_ORG_ID,
      "UTC",
      new Date("2025-09-18T10:00:00Z"),
    );
    expect((await repos.tasks.getState(expectOk(created).id))?.status).toBe("active");
    expect(status.missingUpdates.find((m) => m.taskId === expectOk(created).id)).toBeDefined();
  });
});

describe("task update lifecycle", () => {
  it("rejects duplicate updates for the same task on the same day", async () => {
    const repos = createTestRepositories();
    const service = new ApplicationService(repos);

    const first = await service.createTaskUpdate({
      orgId: SEED_ORG_ID,
      taskId: "task-relay-scoring",
      personId: SEED_PERSON_HASSAN,
      projectId: SEED_PROJECT_RELAY,
      choice: "progress",
      note: "first",
      workDate: "2025-09-18",
      timezone: "UTC",
    });
    expect(first.ok).toBe(true);

    const second = await service.createTaskUpdate({
      orgId: SEED_ORG_ID,
      taskId: "task-relay-scoring",
      personId: SEED_PERSON_HASSAN,
      projectId: SEED_PROJECT_RELAY,
      choice: "progress",
      note: "second",
      workDate: "2025-09-18",
      timezone: "UTC",
    });
    expect(second.ok).toBe(false);
  });

  it("blocked update creates a blocker and sets task state", async () => {
    const repos = createTestRepositories();
    const service = new ApplicationService(repos);

    const result = await service.createTaskUpdate({
      orgId: SEED_ORG_ID,
      taskId: "task-relay-scoring",
      personId: SEED_PERSON_HASSAN,
      projectId: SEED_PROJECT_RELAY,
      choice: "blocked",
      note: "Waiting on staging credentials",
      workDate: "2025-09-18",
      timezone: "UTC",
    });
    expect(result.ok).toBe(true);

    const state = await repos.tasks.getState("task-relay-scoring");
    expect(state?.status).toBe("blocked");
    expect(state?.openBlockerId).toBeTruthy();

    const blockers = await repos.blockers.getByTaskId("task-relay-scoring");
    expect(blockers.some((b) => b.description.includes("staging credentials"))).toBe(true);
  });

  it("completed update completes the task and resolves the blocker", async () => {
    const repos = createTestRepositories();
    const service = new ApplicationService(repos);

    // First block it (seeded blocker on nuherbs task is already there)
    await service.createTaskUpdate({
      orgId: SEED_ORG_ID,
      taskId: "task-nuherbs-kingdee",
      personId: SEED_PERSON_HASSAN,
      projectId: SEED_PROJECT_UVEL,
      choice: "completed",
      note: "shipped",
      workDate: "2025-09-18",
      timezone: "UTC",
    });

    const state = await repos.tasks.getState("task-nuherbs-kingdee");
    expect(state?.status).toBe("completed");
    expect(state?.openBlockerId).toBeNull();
  });

  it("no_activity is a valid update", async () => {
    const repos = createTestRepositories();
    const service = new ApplicationService(repos);

    const result = await service.createTaskUpdate({
      orgId: SEED_ORG_ID,
      taskId: "task-relay-messaging",
      personId: SEED_PERSON_HASSAN,
      projectId: SEED_PROJECT_RELAY,
      choice: "no_activity",
      note: null,
      workDate: "2025-09-18",
      timezone: "UTC",
    });
    expect(result.ok).toBe(true);
  });
});
