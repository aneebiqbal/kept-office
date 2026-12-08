import { describe, it, expect } from "vitest";
import { type Repositories } from "@/application/services";
import { TaskService } from "@/application/task-service";
import { WeeklyPlanService } from "@/application/weekly-plan-service";
import { ProjectAssignmentService } from "@/application/project-assignment-service";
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
import { getWeekStart, addWeeks } from "@/lib/dates";
import { SEED_ORG_ID, SEED_PERSON_ANEEB, SEED_PERSON_HASSAN, SEED_PERSON_MAZAR, SEED_PROJECT_RELAY } from "@/mocks/seeds/seed-ids";

function expectOk<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(`Expected ok result, got: ${result.error}`);
  return result.value;
}

function createTestSetup() {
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
    planService: new WeeklyPlanService(repos),
    assignmentService: new ProjectAssignmentService(repos),
  };
}

describe("WeeklyPlanService", () => {
  it("creates a draft plan for a week", async () => {
    const { planService } = createTestSetup();
    const week = "2099-01-03";
    const plan = await planService.ensurePlan(SEED_ORG_ID, week, SEED_PERSON_ANEEB);
    expect(plan.status).toBe("draft");
    expect(plan.weekStart).toBe(week);
  });

  it("publishing a week activates planned tasks", async () => {
    const { taskService, planService, repos } = createTestSetup();
    const week = "2099-01-03";

    const created = await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_ANEEB,
      title: "Complete authentication module",
      plannedWeek: week,
      forcePlanned: true,
      source: "weekly_plan",
    });
    expect((await repos.tasks.getState(expectOk(created).id))?.status).toBe("planned");

    const result = await planService.publishWeek(SEED_ORG_ID, week, SEED_PERSON_ANEEB, "UTC");
    expect(result.ok).toBe(true);
    expect(expectOk(result).activated).toBe(1);
    expect((await repos.tasks.getState(expectOk(created).id))?.status).toBe("active");

    const plan = await repos.weeklyPlans.getByOrgAndWeek(SEED_ORG_ID, week);
    expect(plan?.status).toBe("published");
  });

  it("duplicate last week copies unfinished work as planned drafts, not live tasks", async () => {
    const { taskService, planService, repos } = createTestSetup();
    const lastWeek = addWeeks(getWeekStart("UTC"), -1);
    const thisWeek = getWeekStart("UTC");

    // Unfinished task from last week
    const unfinished = await taskService.createTask({
      orgId: SEED_ORG_ID, projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN, createdBy: SEED_PERSON_ANEEB,
      title: "Finish 30-question workflow",
      plannedWeek: lastWeek,
      source: "weekly_plan",
    });
    // Completed task from last week — should NOT be copied
    const finished = await taskService.createTask({
      orgId: SEED_ORG_ID, projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN, createdBy: SEED_PERSON_ANEEB,
      title: "Login flow",
      plannedWeek: lastWeek,
      source: "weekly_plan",
    });
    await taskService.completeTask(SEED_ORG_ID, expectOk(finished).id, SEED_PERSON_HASSAN);

    const result = await planService.duplicateLastWeek(SEED_ORG_ID, thisWeek, SEED_PERSON_ANEEB);
    expect(result.ok).toBe(true);
    expect(expectOk(result).created).toBe(1);

    const weekTasks = await repos.tasks.getByOrgAndWeek(SEED_ORG_ID, thisWeek);
    const copied = weekTasks.find((t) => t.title === "Finish 30-question workflow");
    expect(copied).toBeTruthy();
    expect((await repos.tasks.getState(copied!.id))?.status).toBe("planned");
    expect(weekTasks.find((t) => t.title === "Login flow")).toBeUndefined();
    void unfinished;
  });

  it("duplicate does not copy the same task twice", async () => {
    const { taskService, planService } = createTestSetup();
    const lastWeek = addWeeks(getWeekStart("UTC"), -1);
    const thisWeek = getWeekStart("UTC");

    await taskService.createTask({
      orgId: SEED_ORG_ID, projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN, createdBy: SEED_PERSON_ANEEB,
      title: "Recurring support",
      plannedWeek: lastWeek,
      source: "weekly_plan",
    });

    await planService.duplicateLastWeek(SEED_ORG_ID, thisWeek, SEED_PERSON_ANEEB);
    const second = await planService.duplicateLastWeek(SEED_ORG_ID, thisWeek, SEED_PERSON_ANEEB);
    expect(second.ok).toBe(true);
    expect(expectOk(second).created).toBe(0);
  });
});

describe("ProjectAssignmentService", () => {
  it("assigns an owner and contributors without creating tasks", async () => {
    const { assignmentService, repos } = createTestSetup();
    const tasksBefore = (await repos.tasks.getByProjectId(SEED_PROJECT_RELAY)).length;

    const result = await assignmentService.assignTeam({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      ownerId: SEED_PERSON_HASSAN,
      contributorIds: [SEED_PERSON_MAZAR],
      actorId: SEED_PERSON_ANEEB,
    });
    expect(result.ok).toBe(true);
    expect(expectOk(result).ownerId).toBe(SEED_PERSON_HASSAN);
    expect(expectOk(result).contributors).toContain(SEED_PERSON_MAZAR);

    // Project ownership never creates workload
    const tasksAfter = (await repos.tasks.getByProjectId(SEED_PROJECT_RELAY)).length;
    expect(tasksAfter).toBe(tasksBefore);

    const project = await repos.projects.getById(SEED_PROJECT_RELAY);
    expect(project?.primaryOwnerId).toBe(SEED_PERSON_HASSAN);
  });

  it("changing the primary owner updates assignments", async () => {
    const { assignmentService } = createTestSetup();
    await assignmentService.assignTeam({
      orgId: SEED_ORG_ID, projectId: SEED_PROJECT_RELAY,
      ownerId: SEED_PERSON_HASSAN, contributorIds: [SEED_PERSON_MAZAR],
      actorId: SEED_PERSON_ANEEB,
    });
    const updated = await assignmentService.assignTeam({
      orgId: SEED_ORG_ID, projectId: SEED_PROJECT_RELAY,
      ownerId: SEED_PERSON_MAZAR, contributorIds: [],
      actorId: SEED_PERSON_ANEEB,
    });
    expect(updated.ok).toBe(true);
    expect(expectOk(updated).ownerId).toBe(SEED_PERSON_MAZAR);
    expect(expectOk(updated).contributors).toHaveLength(0);
  });
});
