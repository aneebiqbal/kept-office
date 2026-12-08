import { describe, it, expect } from "vitest";
import { MockWorkSessionRepository } from "@/infrastructure/repositories/mock/work-session";
import { MockTaskAttachmentRepository } from "@/infrastructure/repositories/mock/task-attachment";
import { MockTeamRepository, MockTeamMemberRepository } from "@/infrastructure/repositories/mock/team";
import { MockOrganizationInviteRepository } from "@/infrastructure/repositories/mock/invite";


describe("WorkSession", () => {
  it("creates a session on check-in", async () => {
    const repo = new MockWorkSessionRepository();
    const session = await repo.create({
      orgId: "org-1",
      personId: "person-1",
      workDate: "2025-09-28",
      checkedInAt: new Date("2025-09-28T09:07:00Z"),
    });
    expect(session.id).toBeDefined();
    expect(session.checkedInAt).toEqual(new Date("2025-09-28T09:07:00Z"));
    expect(session.dayClosedAt).toBeNull();
    expect(session.checkedOutAt).toBeNull();
  });

  it("fetches session by person and date", async () => {
    const repo = new MockWorkSessionRepository();
    await repo.create({
      orgId: "org-1",
      personId: "person-1",
      workDate: "2025-09-28",
      checkedInAt: new Date(),
    });
    const found = await repo.getByPersonAndDate("person-1", "2025-09-28");
    expect(found).not.toBeNull();
    expect(found?.personId).toBe("person-1");
  });

  it("returns null for non-existent session", async () => {
    const repo = new MockWorkSessionRepository();
    const found = await repo.getByPersonAndDate("person-1", "2025-09-28");
    expect(found).toBeNull();
  });

  it("marks day closed", async () => {
    const repo = new MockWorkSessionRepository();
    const session = await repo.create({
      orgId: "org-1",
      personId: "person-1",
      workDate: "2025-09-28",
      checkedInAt: new Date(),
    });
    const closed = await repo.markDayClosed(session.id, new Date("2025-09-28T18:00:00Z"));
    expect(closed.dayClosedAt).toEqual(new Date("2025-09-28T18:00:00Z"));
  });

  it("marks checked out", async () => {
    const repo = new MockWorkSessionRepository();
    const session = await repo.create({
      orgId: "org-1",
      personId: "person-1",
      workDate: "2025-09-28",
      checkedInAt: new Date(),
    });
    const checkedOut = await repo.markCheckedOut(session.id, new Date("2025-09-28T18:14:00Z"));
    expect(checkedOut.checkedOutAt).toEqual(new Date("2025-09-28T18:14:00Z"));
  });

  it("fetches org sessions for a date", async () => {
    const repo = new MockWorkSessionRepository();
    await repo.create({ orgId: "org-1", personId: "p1", workDate: "2025-09-28", checkedInAt: new Date() });
    await repo.create({ orgId: "org-1", personId: "p2", workDate: "2025-09-28", checkedInAt: new Date() });
    await repo.create({ orgId: "org-2", personId: "p3", workDate: "2025-09-28", checkedInAt: new Date() });

    const org1Sessions = await repo.getByOrgAndDate("org-1", "2025-09-28");
    expect(org1Sessions.length).toBe(2);
  });

  it("fetches unclosed sessions before a date", async () => {
    const repo = new MockWorkSessionRepository();
    const s1 = await repo.create({ orgId: "org-1", personId: "p1", workDate: "2025-09-26", checkedInAt: new Date() });
    await repo.create({ orgId: "org-1", personId: "p1", workDate: "2025-09-27", checkedInAt: new Date() });

    await repo.markDayClosed(s1.id, new Date());
    await repo.markCheckedOut(s1.id, new Date());

    const unclosed = await repo.getUnclosedByPerson("p1", "2025-09-28");
    expect(unclosed.length).toBe(1);
    expect(unclosed[0].workDate).toBe("2025-09-27");
  });

  it("supports date range query", async () => {
    const repo = new MockWorkSessionRepository();
    await repo.create({ orgId: "org-1", personId: "p1", workDate: "2025-09-25", checkedInAt: new Date() });
    await repo.create({ orgId: "org-1", personId: "p1", workDate: "2025-09-26", checkedInAt: new Date() });
    await repo.create({ orgId: "org-1", personId: "p1", workDate: "2025-09-27", checkedInAt: new Date() });

    const sessions = await repo.getByPersonAndDateRange("p1", "2025-09-25", "2025-09-26");
    expect(sessions.length).toBe(2);
  });
});

describe("Task count correctness after assignment", () => {
  it("admin assigns task -> assignee sees it in task count", async () => {
    const { TaskService } = await import("@/application/task-service");
    const { MockOrganizationRepository } = await import("@/infrastructure/repositories/mock/organization");
    const { MockPersonRepository } = await import("@/infrastructure/repositories/mock/person");
    const { MockProjectRepository } = await import("@/infrastructure/repositories/mock/project");
    const { MockTaskRepository } = await import("@/infrastructure/repositories/mock/task");
    const { MockTaskUpdateRepository } = await import("@/infrastructure/repositories/mock/task-update");
    const { MockBlockerRepository } = await import("@/infrastructure/repositories/mock/blocker");
    const { MockCommitmentRepository } = await import("@/infrastructure/repositories/mock/commitment");
    const { MockMessageRepository } = await import("@/infrastructure/repositories/mock/message");
    const { MockEventRepository } = await import("@/infrastructure/repositories/mock/event");
    const { MockNotificationRepository } = await import("@/infrastructure/repositories/mock/notification");
    const { MockClientRepository } = await import("@/infrastructure/repositories/mock/client");
    const { MockWeeklyPlanRepository } = await import("@/infrastructure/repositories/mock/weekly-plan");
    const { MockProjectAssignmentRepository } = await import("@/infrastructure/repositories/mock/project-assignment");
    const { MockTaskContextLinkRepository } = await import("@/infrastructure/repositories/mock/task-context-link");
    const { MockKnowledgeRepository } = await import("@/infrastructure/repositories/mock/knowledge");
    const { MockOrganizationAiRepository } = await import("@/infrastructure/repositories/mock/organization-ai");
    const { MockGitHubRepository } = await import("@/infrastructure/repositories/mock/github");
    const { MockKnowledgeMaintenanceRepository } = await import("@/infrastructure/repositories/mock/knowledge-maintenance");
    const { MockWorkSessionRepository } = await import("@/infrastructure/repositories/mock/work-session");
    const { MockQATaskRepository } = await import("@/infrastructure/repositories/mock/qa-task");
    const { MockQATaskAttachmentRepository } = await import("@/infrastructure/repositories/mock/qa-task-attachment");
    const { SEED_ORG_ID, SEED_PERSON_ANEEB, SEED_PERSON_NAJIULLAH, SEED_PROJECT_RELAY } = await import("@/mocks/seeds/seed-ids");
    const { MockBreakSessionRepository: MockBreakSessionRepo } = await import("@/infrastructure/repositories/mock/break");

    const repos = {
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
    breakSessions: new MockBreakSessionRepo(),
    };

    const taskService = new TaskService(repos);

    const before = (await repos.tasks.getByAssignee(SEED_PERSON_NAJIULLAH)).filter((t) => {
      return t.assignedTo === SEED_PERSON_NAJIULLAH;
    });

    const result = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_NAJIULLAH,
      createdBy: SEED_PERSON_ANEEB,
      title: "Regression test task",
      type: "feature",
      priority: "normal",
      requiresDailyUpdate: true,
      source: "manual",
      timezone: "Asia/Karachi",
    });

    expect(result.ok).toBe(true);

    const after = await repos.tasks.getByAssignee(SEED_PERSON_NAJIULLAH);
    expect(after.length).toBe(before.length + 1);
    const newTask = after.find((t) => t.title === "Regression test task");
    expect(newTask).toBeDefined();
    expect(newTask?.assignedTo).toBe(SEED_PERSON_NAJIULLAH);
  });
});
