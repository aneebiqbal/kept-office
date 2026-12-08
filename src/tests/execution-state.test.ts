import { describe, it, expect } from "vitest";
import { TaskService } from "@/application/task-service";
import { ApplicationService } from "@/application/services";
import { ExecutionSnapshotService } from "@/application/execution-snapshot-service";
import type { Repositories } from "@/application/services";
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
import { SEED_ORG_ID, SEED_PERSON_HASSAN, SEED_PERSON_MAZAR, SEED_PROJECT_RELAY } from "@/mocks/seeds/seed-ids";
import { getWorkDate } from "@/lib/dates";

function expectOk<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(`Expected ok result, got: ${result.error}`);
  return result.value;
}

function createTestSetup(): { repos: Repositories; taskService: TaskService; appService: ApplicationService; service: ExecutionSnapshotService } {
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
    service: new ExecutionSnapshotService(repos),
  };
}

async function getSnapshot(repos: Repositories, service: ExecutionSnapshotService, taskId: string) {
  const snapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC");
  return snapshots.find((s) => s.taskId === taskId);
}

describe("Execution State Derivation — Core States", () => {
  it("ASSIGNED: new task with no interaction", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Brand new task",
    }));

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap).toBeDefined();
    expect(snap!.executionState).toBe("ASSIGNED");
    expect(snap!.seenAt).toBeNull();
    expect(snap!.startedAt).toBeNull();
    expect(snap!.acknowledgedAt).toBeNull();
  });

  it("SEEN: assignee opened task but hasn't started", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Seen task",
    }));
    await repos.tasks.markSeen(task.id, SEED_PERSON_HASSAN);

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("SEEN");
    expect(snap!.seenAt).not.toBeNull();
    expect(snap!.startedAt).toBeNull();
  });

  it("ACKNOWLEDGED: assignee explicitly acknowledged", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Acknowledged task",
    }));
    await repos.tasks.markSeen(task.id, SEED_PERSON_HASSAN);
    await repos.tasks.markAcknowledged(task.id);

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("ACKNOWLEDGED");
  });

  it("STARTED: developer started work but no update text yet", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Started task",
    }));
    await repos.tasks.markSeen(task.id, SEED_PERSON_HASSAN);
    await repos.tasks.markAcknowledged(task.id);
    await repos.tasks.markStarted(task.id);
    // started but state not yet updated with lastUpdateAt (e.g. just clicked start)

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("STARTED");
    expect(snap!.startedAt).not.toBeNull();
  });

  it("IN_PROGRESS: developer has made progress updates", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "In progress task",
    }));
    await repos.tasks.updateState(task.id, {
      status: "active",
      lastUpdateAt: new Date().toISOString(),
      lastUpdateNote: "Working on auth module",
    });
    await repos.tasks.markSeen(task.id, SEED_PERSON_HASSAN);
    await repos.tasks.markStarted(task.id);

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("IN_PROGRESS");
    expect(snap!.lastUpdateText).toBe("Working on auth module");
  });

  it("BLOCKED: open blocker takes precedence over IN_PROGRESS", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Blocked task",
    }));
    await repos.tasks.updateState(task.id, {
      status: "blocked",
      lastUpdateAt: new Date().toISOString(),
      lastUpdateNote: "Was making progress",
    });
    await repos.tasks.markSeen(task.id, SEED_PERSON_HASSAN);
    await repos.tasks.markStarted(task.id);
    const blocker = await repos.blockers.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      taskId: task.id,
      openedBy: SEED_PERSON_HASSAN,
      description: "Waiting on API credentials",
      waitingOnType: "external",
    });
    await repos.tasks.updateState(task.id, { status: "blocked", openBlockerId: blocker.id });

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("BLOCKED");
    expect(snap!.blockedSince).not.toBeNull();
    expect(snap!.waitingOn).toBe("external");
  });

  it("IN_QA: task sent to QA", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "QA task",
    }));
    await repos.tasks.updateState(task.id, {
      status: "active",
      lastUpdateAt: new Date().toISOString(),
      lastUpdateNote: "Done with implementation",
    });
    await repos.tasks.markSeen(task.id, SEED_PERSON_HASSAN);
    await repos.tasks.markStarted(task.id);
    await repos.tasks.markSubmitted(task.id);
    await repos.qaTasks.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      sourceTaskId: task.id,
      createdBy: SEED_PERSON_MAZAR,
      assignedTo: SEED_PERSON_MAZAR,
      message: "Please review auth module",
    });

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("IN_QA");
    expect(snap!.qaState).toBe("pending");
  });

  it("CHANGES_REQUESTED: QA requested changes", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Changes requested task",
    }));
    await repos.tasks.updateState(task.id, {
      status: "active",
      lastUpdateAt: new Date().toISOString(),
    });
    await repos.tasks.markSeen(task.id, SEED_PERSON_HASSAN);
    await repos.tasks.markStarted(task.id);
    await repos.tasks.markSubmitted(task.id);
    const qaTask = await repos.qaTasks.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      sourceTaskId: task.id,
      createdBy: SEED_PERSON_MAZAR,
      assignedTo: SEED_PERSON_MAZAR,
      message: "Please review",
    });
    await repos.qaTasks.updateStatus(qaTask.id, "changes_requested");

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("CHANGES_REQUESTED");
    expect(snap!.qaState).toBe("changes_requested");
  });

  it("CHANGES_REQUESTED takes precedence over BLOCKED", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Changes + blocked task",
    }));
    await repos.tasks.updateState(task.id, { status: "blocked" });
    const blocker = await repos.blockers.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      taskId: task.id,
      openedBy: SEED_PERSON_HASSAN,
      description: "Blocked while in QA",
    });
    await repos.tasks.updateState(task.id, { status: "blocked", openBlockerId: blocker.id });
    await repos.tasks.markSubmitted(task.id);
    const qaTask = await repos.qaTasks.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      sourceTaskId: task.id,
      createdBy: SEED_PERSON_MAZAR,
      assignedTo: SEED_PERSON_MAZAR,
      message: "Review",
    });
    await repos.qaTasks.updateStatus(qaTask.id, "changes_requested");

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("CHANGES_REQUESTED");
  });

  it("COMPLETED tasks are excluded from active snapshots", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Completed task",
    }));
    await repos.tasks.updateState(task.id, { status: "completed" });

    const snapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC");
    const snap = snapshots.find((s) => s.taskId === task.id);
    expect(snap).toBeUndefined();
  });

  it("CANCELLED tasks are excluded from active snapshots", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Cancelled task",
    }));
    await repos.tasks.updateState(task.id, { status: "cancelled" });

    const snapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC");
    const snap = snapshots.find((s) => s.taskId === task.id);
    expect(snap).toBeUndefined();
  });
});

describe("Execution State — Stale Detection", () => {
  it("STALE: active task with no update for >24h", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Stale task",
    }));
    const oldDate = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    await repos.tasks.updateState(task.id, {
      status: "active",
      lastUpdateAt: oldDate,
      lastUpdateNote: "Old update",
    });

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("STALE");
    expect(snap!.isStale).toBe(true);
  });

  it("not stale: task with recent update", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Fresh task",
    }));
    await repos.tasks.updateState(task.id, {
      status: "active",
      lastUpdateAt: new Date().toISOString(),
      lastUpdateNote: "Recent update",
    });

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.isStale).toBe(false);
    expect(snap!.executionState).toBe("IN_PROGRESS");
  });

  it("not stale: blocked task is never marked stale", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Old blocked task",
    }));
    const oldDate = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
    await repos.tasks.updateState(task.id, {
      status: "blocked",
      lastUpdateAt: oldDate,
    });
    const blocker = await repos.blockers.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      taskId: task.id,
      openedBy: SEED_PERSON_HASSAN,
      description: "Long-standing blocker",
    });
    await repos.tasks.updateState(task.id, { status: "blocked", openBlockerId: blocker.id });

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("BLOCKED");
    expect(snap!.isStale).toBe(false);
  });

  it("not stale: task in QA is not stale based on developer updates", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "QA old task",
    }));
    const oldDate = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    await repos.tasks.updateState(task.id, {
      status: "active",
      lastUpdateAt: oldDate,
      lastUpdateNote: "Submitted to QA",
    });
    await repos.tasks.markSubmitted(task.id);
    await repos.qaTasks.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      sourceTaskId: task.id,
      createdBy: SEED_PERSON_MAZAR,
      assignedTo: SEED_PERSON_MAZAR,
      message: "Review",
    });

    const snap = await getSnapshot(repos, service, task.id);
    // IN_QA takes precedence over STALE
    expect(snap!.executionState).toBe("IN_QA");
  });
});

describe("Execution State — Reassignment", () => {
  it("resets seen/acknowledged/started for new assignee", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Reassigned task",
    }));
    await repos.tasks.markSeen(task.id, SEED_PERSON_HASSAN);
    await repos.tasks.markAcknowledged(task.id);
    await repos.tasks.markStarted(task.id);

    // Verify initial state
    let snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("STARTED");

    // Reassign
    expectOk(await taskService.reassignTask(SEED_ORG_ID, task.id, SEED_PERSON_MAZAR, SEED_PERSON_MAZAR));

    // New assignee should see ASSIGNED
    snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("ASSIGNED");
    expect(snap!.assigneeId).toBe(SEED_PERSON_MAZAR);
    expect(snap!.seenAt).toBeNull();
    expect(snap!.acknowledgedAt).toBeNull();
    expect(snap!.startedAt).toBeNull();
  });
});

describe("Execution State — Consistency Invariant", () => {
  it("same task produces same state from getOrgExecutionSnapshots regardless of caller scope", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Consistency test task",
    }));
    await repos.tasks.markSeen(task.id, SEED_PERSON_HASSAN);
    await repos.tasks.markStarted(task.id);

    // Full org scope
    const allSnapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC");
    const orgSnap = allSnapshots.find((s) => s.taskId === task.id);

    // Team-scoped (same person)
    const teamSnapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC", {
      teamPersonIds: [SEED_PERSON_HASSAN],
    });
    const teamSnap = teamSnapshots.find((s) => s.taskId === task.id);

    expect(orgSnap).toBeDefined();
    expect(teamSnap).toBeDefined();
    expect(orgSnap!.executionState).toBe(teamSnap!.executionState);
    expect(orgSnap!.executionState).toBe("STARTED");
  });

  it("overview and team summaries agree on moving count", async () => {
    const { repos, taskService, service } = createTestSetup();

    // Create two tasks — one moving, one not
    const movingTask = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Moving task",
    }));
    await repos.tasks.updateState(movingTask.id, {
      status: "active",
      lastUpdateAt: new Date().toISOString(),
      lastUpdateNote: "Working",
    });
    await repos.tasks.markStarted(movingTask.id);

    expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Stagnant task",
    }));

    const snapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC");
    const overview = service.buildOverview(snapshots);

    expect(overview.moving).toBe(1);
    expect(overview.notStarted).toBeGreaterThanOrEqual(1);
  });
});

describe("Execution State — Attention Rules", () => {
  it("overdue task generates OVERDUE attention item", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Overdue task",
      dueDate: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
    }));
    await repos.tasks.updateState(task.id, { status: "active" });

    const snapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC");
    const attention = service.buildAttentionItems(snapshots, new Date());

    const overdue = attention.find((a) => a.taskId === task.id && a.reason === "OVERDUE");
    expect(overdue).toBeDefined();
    expect(overdue!.label).toBe("Overdue");
  });

  it("blocked task generates BLOCKED attention item", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Blocked attention task",
    }));
    await repos.tasks.updateState(task.id, { status: "blocked" });
    const blocker = await repos.blockers.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      taskId: task.id,
      openedBy: SEED_PERSON_HASSAN,
      description: "Waiting on credentials",
      waitingOnType: "client",
    });
    await repos.tasks.updateState(task.id, { status: "blocked", openBlockerId: blocker.id });

    const snapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC");
    const attention = service.buildAttentionItems(snapshots, new Date());

    const blocked = attention.find((a) => a.taskId === task.id && a.reason === "BLOCKED");
    expect(blocked).toBeDefined();
    expect(blocked!.detail).toContain("client");
  });

  it("QA changes requested generates attention item", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "QA changes attention task",
    }));
    await repos.tasks.updateState(task.id, { status: "active" });
    await repos.tasks.markSubmitted(task.id);
    const qaTask = await repos.qaTasks.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      sourceTaskId: task.id,
      createdBy: SEED_PERSON_MAZAR,
      assignedTo: SEED_PERSON_MAZAR,
      message: "Review",
    });
    await repos.qaTasks.updateStatus(qaTask.id, "changes_requested");

    const snapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC");
    const attention = service.buildAttentionItems(snapshots, new Date());

    const qaAttention = attention.find((a) => a.taskId === task.id && a.reason === "QA_CHANGES_REQUESTED");
    expect(qaAttention).toBeDefined();
  });
});

describe("Execution State — Timeline", () => {
  it("builds timeline from activity events in chronological order", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Timeline test task",
    }));

    // Add some events manually
    await repos.events.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      taskId: task.id,
      actorId: SEED_PERSON_HASSAN,
      eventType: "TASK_VIEWED",
      payload: {},
    });
    await repos.events.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      taskId: task.id,
      actorId: SEED_PERSON_HASSAN,
      eventType: "TASK_STARTED",
      payload: {},
    });

    const timeline = await service.getTaskTimeline(SEED_ORG_ID, task.id);

    // Filter to only our task's events (seed events may exist for the project)
    const taskEvents = timeline.filter((e) => e.eventType === "TASK_VIEWED" || e.eventType === "TASK_STARTED");
    expect(taskEvents.length).toBe(2);
    expect(taskEvents[0].eventType).toBe("TASK_VIEWED");
    expect(taskEvents[1].eventType).toBe("TASK_STARTED");
  });

  it("timeline events have actor names resolved", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Actor timeline task",
    }));

    await repos.events.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      taskId: task.id,
      actorId: SEED_PERSON_HASSAN,
      eventType: "TASK_VIEWED",
      payload: {},
    });

    const timeline = await service.getTaskTimeline(SEED_ORG_ID, task.id);
    const viewedEvent = timeline.find((e) => e.eventType === "TASK_VIEWED");
    expect(viewedEvent).toBeDefined();
    expect(viewedEvent!.actorName).not.toBeNull();
  });
});

describe("Execution State — Precedence Edge Cases", () => {
  it("SEEN without ACKNOWLEDGED stays SEEN even after starting if markStarted not called", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Seen but not started",
    }));
    await repos.tasks.markSeen(task.id, SEED_PERSON_HASSAN);
    // Don't mark acknowledged or started

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("SEEN");
  });

  it("ASSIGNED state: task assigned but markSeen called by wrong person stays ASSIGNED", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Wrong person seen",
    }));
    // markSeen only records if personId matches assignedTo
    await repos.tasks.markSeen(task.id, SEED_PERSON_MAZAR);

    const snap = await getSnapshot(repos, service, task.id);
    // markSeen checks assigned_to === person_id, so it shouldn't record
    expect(snap!.executionState).toBe("ASSIGNED");
  });
});

describe("Execution State — Planned Work", () => {
  it("planned tasks are excluded from execution snapshots", async () => {
    const { taskService, service } = createTestSetup();
    const planned = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Future planned task",
      plannedWeek: "2099-01-05",
    }));

    const snapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC");
    expect(snapshots.find((s) => s.taskId === planned.id)).toBeUndefined();
    // The seed's next-week planned task must not leak in either.
    expect(snapshots.find((s) => s.taskId === "task-relay-next-week")).toBeUndefined();
  });
});

describe("Execution State — Submitted Without Active QA", () => {
  it("SUBMITTED: submitted task with no active QA task", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Submitted task",
    }));
    await repos.tasks.updateState(task.id, { status: "active" });
    await repos.tasks.markSubmitted(task.id);

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.executionState).toBe("SUBMITTED");
  });
});

describe("Execution State — Additional Attention Rules", () => {
  it("unacknowledged high-priority task generates UNACKNOWLEDGED_HIGH attention", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "High priority task",
      priority: "high",
    }));
    await repos.tasks.updateState(task.id, { status: "active" });

    const snapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC");
    const attention = service.buildAttentionItems(snapshots, new Date());
    expect(attention.some((a) => a.taskId === task.id && a.reason === "UNACKNOWLEDGED_HIGH")).toBe(true);
  });

  it("in-progress task without today's update generates MISSING_DAILY_UPDATE attention", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Needs update task",
      requiresDailyUpdate: true,
    }));
    await repos.tasks.updateState(task.id, {
      status: "active",
      lastUpdateAt: new Date().toISOString(),
      lastUpdateNote: "Working",
    });
    await repos.tasks.markStarted(task.id);

    const snapshots = await service.getOrgExecutionSnapshots(SEED_ORG_ID, "UTC");
    const attention = service.buildAttentionItems(snapshots, new Date());
    expect(attention.some((a) => a.taskId === task.id && a.reason === "MISSING_DAILY_UPDATE")).toBe(true);
  });
});

describe("Execution State — Due Dates", () => {
  it("task due today is not overdue", async () => {
    const { repos, taskService, service } = createTestSetup();
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Due today task",
      dueDate: getWorkDate("UTC"),
    }));
    await repos.tasks.updateState(task.id, { status: "active" });

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.isOverdue).toBe(false);
  });

  it("task due yesterday is overdue", async () => {
    const { repos, taskService, service } = createTestSetup();
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const task = expectOk(await taskService.createTask({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: SEED_PERSON_MAZAR,
      title: "Overdue task",
      dueDate: yesterday,
    }));
    await repos.tasks.updateState(task.id, { status: "active" });

    const snap = await getSnapshot(repos, service, task.id);
    expect(snap!.isOverdue).toBe(true);
  });
});
