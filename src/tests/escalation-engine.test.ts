import { describe, it, expect } from "vitest";
import { ExecutionEscalationService } from "@/application/execution-escalation-service";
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
import type { Task } from "@/domain/tasks/task";
import type { TaskState } from "@/domain/tasks/task";
import type { QATask } from "@/domain/qa/qa-task";

function createTestRepos(): Repositories {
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

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    orgId: "org-1",
    projectId: "proj-1",
    assignedTo: "person-1",
    createdBy: "admin-1",
    type: "feature",
    title: "Test task",
    context: null,
    priority: "normal",
    requiresDailyUpdate: true,
    source: "manual",
    plannedWeek: null,
    startDate: null,
    dueDate: null,
    checklist: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    completedAt: null,
    ...overrides,
  };
}

function makeState(overrides: Partial<TaskState> = {}): TaskState {
  return {
    taskId: "task-1",
    orgId: "org-1",
    status: "active",
    lastUpdateAt: null,
    lastUpdateNote: null,
    openBlockerId: null,
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeNow(): Date {
  // Monday 2026-10-05 14:00 UTC (working hours)
  return new Date("2026-10-05T14:00:00Z");
}

describe("ExecutionEscalationService", () => {
  it("NORMAL: task in progress with recent update", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow();
    const task = makeTask({ createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000) });
    const state = makeState({ lastUpdateAt: new Date(now.getTime() - 30 * 60 * 1000).toISOString() });

    const result = service.evaluate({
      task, state, qa: null, hasOpenBlocker: false, blockerAgeHours: null,
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 18,
    });

    expect(result.level).toBe("NORMAL");
  });

  it("REMINDER: assigned 2h ago, not seen", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow();
    const task = makeTask({ createdAt: new Date(now.getTime() - 3 * 60 * 60 * 1000) });

    const result = service.evaluate({
      task, state: makeState(), qa: null, hasOpenBlocker: false, blockerAgeHours: null,
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 18,
    });

    expect(result.level).toBe("REMINDER");
    expect(result.reason).toBe("UNSEEN");
    expect(result.notifyAssignee).toBe(true);
    expect(result.notifyLead).toBe(false);
  });

  it("REMINDER: started but no update for 4+ hours", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow();
    const task = makeTask({
      createdAt: new Date(now.getTime() - 8 * 60 * 60 * 1000),
      seenAt: new Date(now.getTime() - 7 * 60 * 60 * 1000),
      startedAt: new Date(now.getTime() - 6 * 60 * 60 * 1000),
    });
    const state = makeState({ lastUpdateAt: new Date(now.getTime() - 5 * 60 * 60 * 1000).toISOString() });

    const result = service.evaluate({
      task, state, qa: null, hasOpenBlocker: false, blockerAgeHours: null,
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 18,
    });

    expect(result.level).toBe("REMINDER");
    expect(result.reason).toBe("NO_RECENT_UPDATE");
  });

  it("ATTENTION: due later today, not started", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow(); // 14:00 UTC
    const dueDateStr = "2026-10-06"; // Tomorrow
    const task = makeTask({
      createdAt: new Date(now.getTime() - 4 * 60 * 60 * 1000),
      dueDate: dueDateStr,
    });

    const result = service.evaluate({
      task, state: makeState(), qa: null, hasOpenBlocker: false, blockerAgeHours: null,
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 23,
    });

    expect(result.level).toBe("ATTENTION");
    expect(result.notifyAssignee).toBe(true);
    expect(result.notifyLead).toBe(true);
  });

  it("ATTENTION: high priority, no update for 5+ hours", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow();
    const task = makeTask({
      createdAt: new Date(now.getTime() - 8 * 60 * 60 * 1000),
      startedAt: new Date(now.getTime() - 7 * 60 * 60 * 1000),
      priority: "high",
    });
    const state = makeState({ lastUpdateAt: new Date(now.getTime() - 6 * 60 * 60 * 1000).toISOString() });

    const result = service.evaluate({
      task, state, qa: null, hasOpenBlocker: false, blockerAgeHours: null,
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 18,
    });

    expect(result.level).toBe("ATTENTION");
  });

  it("URGENT: due within 2 hours, not started", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow();
    const task = makeTask({
      createdAt: new Date(now.getTime() - 4 * 60 * 60 * 1000),
      dueDate: "2026-10-05", // Due today (end of day)
    });

    const result = service.evaluate({
      task, state: makeState(), qa: null, hasOpenBlocker: false, blockerAgeHours: null,
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 14, // Due at 14:00
    });

    expect(result.level).toBe("URGENT");
  });

  it("CRITICAL: urgent priority overdue with no update", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow();
    const task = makeTask({
      createdAt: new Date(now.getTime() - 24 * 60 * 60 * 1000),
      startedAt: new Date(now.getTime() - 20 * 60 * 60 * 1000),
      priority: "urgent",
      dueDate: "2026-10-04", // Yesterday
    });
    const state = makeState({ lastUpdateAt: new Date(now.getTime() - 8 * 60 * 60 * 1000).toISOString() });

    const result = service.evaluate({
      task, state, qa: null, hasOpenBlocker: false, blockerAgeHours: null,
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 18,
    });

    expect(result.level).toBe("CRITICAL");
    expect(result.notifyAssignee).toBe(true);
    expect(result.notifyLead).toBe(true);
    expect(result.notifyAdmin).toBe(true);
  });

  it("CRITICAL: blocked for more than 48 hours", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow();
    const task = makeTask({
      createdAt: new Date(now.getTime() - 72 * 60 * 60 * 1000),
      startedAt: new Date(now.getTime() - 60 * 60 * 60 * 1000),
    });

    const result = service.evaluate({
      task, state: makeState(), qa: null, hasOpenBlocker: true, blockerAgeHours: 72,
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 18,
    });

    expect(result.level).toBe("CRITICAL");
    expect(result.reason).toBe("BLOCKED_TOO_LONG");
  });

  it("does NOT escalate blocked tasks as silence when blocker is fresh", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow();
    const task = makeTask({
      createdAt: new Date(now.getTime() - 48 * 60 * 60 * 1000),
      seenAt: new Date(now.getTime() - 47 * 60 * 60 * 1000),
      startedAt: new Date(now.getTime() - 40 * 60 * 60 * 1000),
    });
    const state = makeState({ lastUpdateAt: new Date(now.getTime() - 20 * 60 * 60 * 1000).toISOString() });

    const result = service.evaluate({
      task, state, qa: null, hasOpenBlocker: true, blockerAgeHours: 2, // Very recent blocker
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 18,
    });

    // Blocked for only 2h, not too long — should not be escalated as silence
    expect(result.level).toBe("NORMAL");
  });

  it("escalation is context-aware: no weekend escalation for age", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const saturday = new Date("2026-10-04T14:00:00Z"); // Saturday
    const task = makeTask({
      createdAt: new Date(saturday.getTime() - 3 * 60 * 60 * 1000),
    });

    const result = service.evaluate({
      task, state: makeState(), qa: null, hasOpenBlocker: false, blockerAgeHours: null,
      timezone: "UTC", now: saturday, workingHoursStart: 9, workingHoursEnd: 18,
    });

    // Assigned 3h ago, not seen → REMINDER regardless of weekend
    expect(result.level).toBe("REMINDER");
  });

  it("QA changes pending triggers URGENT after 24h", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow();
    const task = makeTask({
      createdAt: new Date(now.getTime() - 48 * 60 * 60 * 1000),
      submittedAt: new Date(now.getTime() - 30 * 60 * 60 * 1000),
    });
    const state = makeState({ lastUpdateAt: new Date(now.getTime() - 30 * 60 * 60 * 1000).toISOString() });
    const qa: QATask = {
      id: "qa-1",
      orgId: "org-1",
      projectId: "proj-1",
      sourceTaskId: "task-1",
      createdBy: "admin-1",
      assignedTo: "qa-1",
      message: "Changes requested",
      status: "changes_requested",
      reasonNotStarted: null,
      startedAt: null,
      passedAt: null,
      changesRequestedAt: new Date(),
      completedAt: null,
      deadlineAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = service.evaluate({
      task, state, qa, hasOpenBlocker: false, blockerAgeHours: null,
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 18,
    });

    expect(result.level).toBe("URGENT");
    expect(result.reason).toBe("QA_CHANGES_PENDING");
  });
});

describe("ExecutionEscalationService — Priority Precedence", () => {
  it("blocked > no-recent-update when blocker is fresh", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow();
    const task = makeTask({
      createdAt: new Date(now.getTime() - 8 * 60 * 60 * 1000),
      seenAt: new Date(now.getTime() - 7 * 60 * 60 * 1000),
      startedAt: new Date(now.getTime() - 7 * 60 * 60 * 1000),
    });
    const state = makeState({ lastUpdateAt: new Date(now.getTime() - 6 * 60 * 60 * 1000).toISOString() });

    const result = service.evaluate({
      task, state, qa: null, hasOpenBlocker: true, blockerAgeHours: 2,
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 18,
    });

    // Fresh blocker (2h) — should not escalate as silence
    expect(result.level).toBe("NORMAL");
  });

  it("urgent overdue > high priority in-progress", () => {
    const service = new ExecutionEscalationService(createTestRepos());
    const now = makeNow();
    const task = makeTask({
      createdAt: new Date(now.getTime() - 48 * 60 * 60 * 1000),
      priority: "normal", // Not urgent — so the urgent-overdue check doesn't fire
      dueDate: "2026-10-03", // 2 days overdue
    });
    const state = makeState({ lastUpdateAt: new Date(now.getTime() - 10 * 60 * 60 * 1000).toISOString() });

    const result = service.evaluate({
      task, state, qa: null, hasOpenBlocker: false, blockerAgeHours: null,
      timezone: "UTC", now, workingHoursStart: 9, workingHoursEnd: 18,
    });

    expect(result.level).toBe("CRITICAL");
    expect(result.reason).toBe("COMMITMENT_AT_RISK");
  });
});
