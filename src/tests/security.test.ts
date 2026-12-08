import { describe, it, expect } from "vitest";
import { ProjectAIContextService, AIContextAuthorizationError } from "@/ai/context/builder";
import type { AuthContext } from "@/infrastructure/auth/context";
import type { ProjectRepository } from "@/infrastructure/repositories/contracts/project";
import type { TaskRepository } from "@/infrastructure/repositories/contracts/task";
import type { CommitmentRepository } from "@/infrastructure/repositories/contracts/commitment";
import type { EventRepository } from "@/infrastructure/repositories/contracts/event";
import { ExecutionAccessPolicy } from "@/application/execution-access-policy";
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

describe("AI Context Isolation", () => {
  const orgAId = "org-a-0000-0000-0000-000000000001";
  const orgBId = "org-b-0000-0000-0000-000000000001";
  const orgAProject = "proj-a-0000-0000-0000-000000000001";
  const orgBProject = "proj-b-0000-0000-0000-000000000001";

  const createContextService = (projectOrgId: string, projectId: string) => {
    const projectRepo: ProjectRepository = {
      getById: async (id) => {
        if (id === projectId) {
          return {
            id: projectId,
            orgId: projectOrgId,
            clientId: "client-001",
            name: "Test Project",
            slug: "test-project",
            description: null,
            status: "active",
            createdFromLead: false,
            primaryOwnerId: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
        }
        return null;
      },
      getBySlug: async () => null,
      getByIds: async () => new Map(),
      getByOrgId: async () => [],
      getByClientId: async () => [],
      getByOwnerId: async () => [],
      create: async () => {
        throw new Error("Not implemented");
      },
      updateStatus: async () => {
        throw new Error("Not implemented");
      },
      updatePrimaryOwner: async () => {
        throw new Error("Not implemented");
      },
      addFact: async () => ({
        id: "fact-001",
        orgId: projectOrgId,
        projectId,
        factType: "context",
        fact: "Test fact",
        source: null,
        confidence: 100,
        addedBy: null,
        createdAt: new Date(),
      }),
      getFacts: async () => [],
    };

    const taskRepo: TaskRepository = {
      getById: async () => null,
      getByIds: async () => new Map(),
      getByProjectId: async () => [],
      getByProjectIds: async () => new Map(),
      getByAssignee: async () => [],
      getByOrgId: async () => [],
      getByOrgAndWeek: async () => [],
      create: async () => {
        throw new Error("Not implemented");
      },
      update: async () => {
        throw new Error("Not implemented");
      },
      getState: async () => null,
      getStatesByTaskIds: async () => new Map(),
      upsertState: async () => {
        throw new Error("Not implemented");
      },
      updateState: async () => {
        throw new Error("Not implemented");
      },
      activateDueForAssignee: async () => 0,
      activateDueForOrg: async () => 0,
      markSeen: async () => {},
      markAcknowledged: async () => {},
      markStarted: async () => {},
      markSubmitted: async () => {},
    };

    const commitmentRepo: CommitmentRepository = {
      getById: async () => null,
      getByProjectId: async () => [],
      getByOwnerId: async () => [],
      getOpenByProject: async () => [],
      getOpenByProjectIds: async () => new Map(),
      getOpenByOrg: async () => [],
      create: async () => {
        throw new Error("Not implemented");
      },
      updateStatus: async () => {
        throw new Error("Not implemented");
      },
    };

    const eventRepo: EventRepository = {
      getByProject: async () => [],
      getByProjectIds: async () => new Map(),
      getByProjectPaginated: async () => ({ items: [], nextCursor: null, totalCount: 0 }),
      getByOrg: async () => [],
      getByTaskAndType: async () => [],
      create: async () => {
        throw new Error("Not implemented");
      },
      getExternalEvent: async () => null,
      createExternalEvent: async () => {
        throw new Error("Not implemented");
      },
      markExternalEventProcessed: async () => {},
      createAiRun: async () => {
        throw new Error("Not implemented");
      },
      listAiRunsByOrg: async () => [],
      getAiUsageByOrg: async () => ({
        totalCalls: 0,
        totalTokensIn: 0,
        totalTokensOut: 0,
        totalCostUsd: 0,
        byProvider: [],
      }),
    };

    return new ProjectAIContextService({
      projectRepo,
      taskRepo,
      commitmentRepo,
      eventRepo,
    });
  };

  it("Org A cannot access Org B project context - throws authorization error", async () => {
    const service = createContextService(orgBId, orgBProject);

    const orgAContext: AuthContext = {
      authUserId: "user-001",
      person: {
        id: "person-001",
        orgId: orgAId,
        authUserId: "user-001",
        name: "Org A User",
        email: "user@orga.com",
        role: "developer",
        avatarUrl: null,
        communicationProfile: {},
        active: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      organization: { id: orgAId, name: "Org A", timezone: "UTC" },
    };

    // Org A user tries to get context for Org B's project
    await expect(service.getReplyContext(orgAContext, orgBProject))
      .rejects.toThrow(AIContextAuthorizationError);
  });

  it("Org A can access its own project context", async () => {
    const service = createContextService(orgAId, orgAProject);

    const orgAContext: AuthContext = {
      authUserId: "user-001",
      person: {
        id: "person-001",
        orgId: orgAId,
        authUserId: "user-001",
        name: "Org A User",
        email: "user@orga.com",
        role: "developer",
        avatarUrl: null,
        communicationProfile: {},
        active: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      organization: { id: orgAId, name: "Org A", timezone: "UTC" },
    };

    const context = await service.getReplyContext(orgAContext, orgAProject);

    // Should return context for own project
    expect(context.contextSources.length).toBeGreaterThan(0);
  });

  it("Org A cannot access Org B day-close context - throws authorization error", async () => {
    const service = createContextService(orgBId, orgBProject);

    const orgAContext: AuthContext = {
      authUserId: "user-001",
      person: {
        id: "person-001",
        orgId: orgAId,
        authUserId: "user-001",
        name: "Org A User",
        email: "user@orga.com",
        role: "developer",
        avatarUrl: null,
        communicationProfile: {},
        active: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      organization: { id: orgAId, name: "Org A", timezone: "UTC" },
    };

    await expect(service.getDayCloseContext(orgAContext, orgBProject, "resp-001"))
      .rejects.toThrow(AIContextAuthorizationError);
  });

  it("Org A cannot access Org B claim safety context - throws authorization error", async () => {
    const service = createContextService(orgBId, orgBProject);

    const orgAContext: AuthContext = {
      authUserId: "user-001",
      person: {
        id: "person-001",
        orgId: orgAId,
        authUserId: "user-001",
        name: "Org A User",
        email: "user@orga.com",
        role: "developer",
        avatarUrl: null,
        communicationProfile: {},
        active: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      organization: { id: orgAId, name: "Org A", timezone: "UTC" },
    };

    await expect(service.getClaimSafetyContext(orgAContext, orgBProject))
      .rejects.toThrow(AIContextAuthorizationError);
  });
});

describe("Execution Access Policy — Cross-Role Escalation Security", () => {
  function createRepos(): Repositories {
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

  it("Developer cannot view organization-wide execution", () => {
    const policy = new ExecutionAccessPolicy(createRepos());
    const developer = { id: SEED_PERSON_HASSAN, orgId: SEED_ORG_ID, role: "developer" };
    expect(policy.canViewOrganizationExecution(developer)).toBe(false);
  });

  it("Admin can view organization-wide execution", () => {
    const policy = new ExecutionAccessPolicy(createRepos());
    const admin = { id: "admin-1", orgId: SEED_ORG_ID, role: "admin" };
    expect(policy.canViewOrganizationExecution(admin)).toBe(true);
  });

  it("Team Lead cannot view unrelated team's escalations", async () => {
    const policy = new ExecutionAccessPolicy(createRepos());
    // teamLeadB is defined at the bottom of the file and leads a different team
    const canSee = await policy.canViewTeam(teamLeadB, "team-frontend-id");
    expect(canSee).toBe(false);
  });

  it("Developer cannot see tasks in unassigned projects", async () => {
    const policy = new ExecutionAccessPolicy(createRepos());
    const developer = { id: SEED_PERSON_HASSAN, orgId: SEED_ORG_ID, role: "developer" };
    // Create a task in a project Hassan is NOT assigned to
    const otherTask = await createRepos().tasks.create({
      orgId: SEED_ORG_ID,
      projectId: "unassigned-project-id",
      assignedTo: SEED_PERSON_MAZAR,
      createdBy: "admin-1",
      type: "feature",
      title: "Other project task",
    });
    const canView = await policy.canViewTask(developer, otherTask);
    expect(canView).toBe(false);
  });

  it("Admin can escalate any task in org", async () => {
    const policy = new ExecutionAccessPolicy(createRepos());
    const admin = { id: "admin-1", orgId: SEED_ORG_ID, role: "admin" };
    const task = await createRepos().tasks.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: "admin-1",
      type: "feature",
      title: "Any task",
    });
    const canEscalate = await policy.canEscalateTask(admin, task);
    expect(canEscalate).toBe(true);
  });

  it("Developer cannot escalate tasks", async () => {
    const policy = new ExecutionAccessPolicy(createRepos());
    const developer = { id: SEED_PERSON_HASSAN, orgId: SEED_ORG_ID, role: "developer" };
    const task = await createRepos().tasks.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: "admin-1",
      type: "feature",
      title: "Own task",
    });
    const canEscalate = await policy.canEscalateTask(developer, task);
    expect(canEscalate).toBe(false);
  });

  it("Team Lead can escalate tasks for direct reports only", async () => {
    const repos = createRepos();
    const policy = new ExecutionAccessPolicy(repos);
    const teamLead = { id: "lead-1", orgId: SEED_ORG_ID, role: "team_lead" };

    // Task assigned to Hassan (who is on a team led by lead-1)
    const hassanTask = await repos.tasks.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      assignedTo: SEED_PERSON_HASSAN,
      createdBy: "admin-1",
      type: "feature",
      title: "Hassan's task",
    });

    // Without team membership, Team Lead shouldn't be able to escalate
    const canEscalate = await policy.canEscalateTask(teamLead, hassanTask);
    expect(canEscalate).toBe(false);
  });

  it("QA cannot see unrelated project escalations", async () => {
    const policy = new ExecutionAccessPolicy(createRepos());
    const qa = { id: SEED_PERSON_MAZAR, orgId: SEED_ORG_ID, role: "qa" };
    const canViewOrg = policy.canViewOrganizationExecution(qa);
    expect(canViewOrg).toBe(false);
  });
});

const teamLeadB = { id: "lead-b", orgId: SEED_ORG_ID, role: "team_lead" };
