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
import { AiRouter } from "@/infrastructure/ai/router";
import { AiConfigurationError, OrganizationAiRuntime } from "@/infrastructure/ai/org-runtime";
import { RouterAiService } from "@/infrastructure/ai/router-ai-service";
import type { AiExecutor } from "@/infrastructure/ai/router";
import { PostgresNotificationRepository } from "@/infrastructure/repositories/postgres/notification";
import { MockWorkSessionRepository } from "@/infrastructure/repositories/mock/work-session";
import { PostgresWorkSessionRepository } from "@/infrastructure/repositories/postgres/work-session";
import { MockTaskAttachmentRepository } from "@/infrastructure/repositories/mock/task-attachment";
import { PostgresTaskAttachmentRepository } from "@/infrastructure/repositories/postgres/task-attachment";
import { MockQATaskRepository } from "@/infrastructure/repositories/mock/qa-task";
import { PostgresQATaskRepository } from "@/infrastructure/repositories/postgres/qa-task";
import { MockQATaskAttachmentRepository } from "@/infrastructure/repositories/mock/qa-task-attachment";
import { PostgresQATaskAttachmentRepository } from "@/infrastructure/repositories/postgres/qa-task-attachment";
import {
  MockTeamRepository,
  MockTeamMemberRepository,
} from "@/infrastructure/repositories/mock/team";
import {
  PostgresTeamRepository,
  PostgresTeamMemberRepository,
} from "@/infrastructure/repositories/postgres/team";
import { MockOrganizationInviteRepository } from "@/infrastructure/repositories/mock/invite";
import { PostgresOrganizationInviteRepository } from "@/infrastructure/repositories/postgres/invite";
import { MockBreakSessionRepository } from "@/infrastructure/repositories/mock/break";
import { PostgresBreakSessionRepository } from "@/infrastructure/repositories/postgres/break";
import { PostgresOrganizationRepository } from "@/infrastructure/repositories/postgres/organization";
import { PostgresPersonRepository } from "@/infrastructure/repositories/postgres/person";
import { PostgresClientRepository } from "@/infrastructure/repositories/postgres/client";
import { PostgresProjectRepository } from "@/infrastructure/repositories/postgres/project";
import { PostgresTaskRepository } from "@/infrastructure/repositories/postgres/task";
import { PostgresTaskUpdateRepository } from "@/infrastructure/repositories/postgres/task-update";
import { PostgresBlockerRepository } from "@/infrastructure/repositories/postgres/blocker";
import { PostgresCommitmentRepository } from "@/infrastructure/repositories/postgres/commitment";
import { PostgresMessageRepository } from "@/infrastructure/repositories/postgres/message";
import { PostgresEventRepository } from "@/infrastructure/repositories/postgres/event";
import { PostgresWeeklyPlanRepository } from "@/infrastructure/repositories/postgres/weekly-plan";
import { PostgresProjectAssignmentRepository } from "@/infrastructure/repositories/postgres/project-assignment";
import { PostgresTaskContextLinkRepository } from "@/infrastructure/repositories/postgres/task-context-link";
import { PostgresKnowledgeRepository } from "@/infrastructure/repositories/postgres/knowledge";
import { PostgresOrganizationAiRepository } from "@/infrastructure/repositories/postgres/organization-ai";
import { PostgresGitHubRepository } from "@/infrastructure/repositories/postgres/github";
import { PostgresKnowledgeMaintenanceRepository } from "@/infrastructure/repositories/postgres/knowledge-maintenance";
import { MockAuthService } from "@/infrastructure/auth/mock/mock-auth";
import { MockAuthContextService } from "@/infrastructure/auth/context";
import { NeonAuthContextService } from "@/infrastructure/auth/neon/neon-auth";
import type { AuthContextService } from "@/infrastructure/auth/context";
import { MockAiService } from "@/infrastructure/ai/mock/mock-ai";
import { ApplicationService } from "@/application/services";
import type { Repositories } from "@/application/services";
import type { AuthService } from "@/infrastructure/auth/contracts/auth";
import type { AiService } from "@/infrastructure/ai/contracts/ai";
import { getEnv } from "@/lib/env";
import { SEED_PERSON_ANEEB } from "@/mocks/seeds/seed-ids";
import { withOrgContext } from "@/infrastructure/db/session";

interface AiRuntime {
  service: AiService;
  executor: AiExecutor;
}

/**
 * Executor used when no organisation context is available. It never falls back
 * to environment credentials — it fails with a clear configuration error.
 */
function unconfiguredAiExecutor(): AiExecutor {
  const fail = () => Promise.reject(
    new AiConfigurationError(
      "AI is not configured for this organisation. Ask an organisation administrator to connect an AI provider in Settings → AI providers.",
    ),
  );
  return { generateText: fail, generateStructured: fail };
}

/**
 * Build the single AI runtime. Every request resolves providers through the
 * organisation's saved routing configuration.
 *
 * `AI_MOCK_MODE=true` is an explicit development/test switch that returns the
 * mock service. It is never a production fallback: with the default, an
 * organisation without routing raises a controlled configuration error instead
 * of using platform environment credentials or mock output.
 */
export function createAiRuntime(
  env: ReturnType<typeof getEnv>,
  repositories: Repositories,
  orgId?: string,
): AiRuntime {
  if (env.AI_MOCK_MODE === "true") {
    return { service: new MockAiService(), executor: new AiRouter({}) };
  }

  const executor = orgId
    ? new OrganizationAiRuntime({
        orgId,
        repository: repositories.organizationAi,
        events: repositories.events,
      })
    : unconfiguredAiExecutor();

  return { service: new RouterAiService(executor), executor };
}

interface ServiceContainer {
  repositories: Repositories;
  applicationService: ApplicationService;
  authService: AuthService;
  authContextService: AuthContextService;
  aiService: AiService;
  /** Raw executor used by features that generate their own prompts. */
  aiExecutor: AiExecutor;
}

const mockRuntime = globalThis as typeof globalThis & { keptMockContainer?: ServiceContainer; keptMockContainerVersion?: number };

function buildMockContainer(): ServiceContainer {
  const repositories: Repositories = {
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

  return {
    repositories,
    applicationService: new ApplicationService(repositories),
    authService: new MockAuthService(repositories.people),
    authContextService: new MockAuthContextService(
      repositories.people,
      repositories.organizations,
      SEED_PERSON_ANEEB,
    ),
    aiService: new MockAiService(),
    aiExecutor: new AiRouter({}),
  };
}

function buildPostgresContainer(
  getCookie?: () => string | null,
  orgId?: string,
): ServiceContainer {
  const repositories: Repositories = {
    organizations: new PostgresOrganizationRepository(),
    people: new PostgresPersonRepository(),
    clients: new PostgresClientRepository(),
    projects: new PostgresProjectRepository(),
    tasks: new PostgresTaskRepository(),
    taskUpdates: new PostgresTaskUpdateRepository(),
    blockers: new PostgresBlockerRepository(),
    commitments: new PostgresCommitmentRepository(),
    messages: new PostgresMessageRepository(),
    events: new PostgresEventRepository(),
    weeklyPlans: new PostgresWeeklyPlanRepository(),
    projectAssignments: new PostgresProjectAssignmentRepository(),
    taskContextLinks: new PostgresTaskContextLinkRepository(),
    knowledge: new PostgresKnowledgeRepository(),
    organizationAi: new PostgresOrganizationAiRepository(),
    github: new PostgresGitHubRepository(),
    knowledgeMaintenance: new PostgresKnowledgeMaintenanceRepository(),
    notifications: new PostgresNotificationRepository(),
    workSessions: new PostgresWorkSessionRepository(),
    taskAttachments: new PostgresTaskAttachmentRepository(),
    qaTasks: new PostgresQATaskRepository(),
    qaTaskAttachments: new PostgresQATaskAttachmentRepository(),
    teams: new PostgresTeamRepository(),
    teamMembers: new PostgresTeamMemberRepository(),
    invites: new PostgresOrganizationInviteRepository(),
    breakSessions: new PostgresBreakSessionRepository(),
  };

  const env = getEnv();
  const aiRuntime = createAiRuntime(env, repositories, orgId);

  if (env.AUTH_PROVIDER === "neon") {
    const cookieGetter = getCookie ?? (() => null);
    return {
      repositories,
      applicationService: new ApplicationService(repositories, {
        useTransactions: true,
      }),
      authService: new MockAuthService(repositories.people),
      authContextService: new NeonAuthContextService({
        personRepo: repositories.people,
        orgRepo: repositories.organizations,
        getCookie: cookieGetter,
      }),
      aiService: aiRuntime.service,
      aiExecutor: aiRuntime.executor,
    };
  }

  return {
    repositories,
    applicationService: new ApplicationService(repositories, {
      useTransactions: true,
    }),
    authService: new MockAuthService(repositories.people),
    authContextService: new MockAuthContextService(
      repositories.people,
      repositories.organizations,
      SEED_PERSON_ANEEB,
    ),
    aiService: aiRuntime.service,
    aiExecutor: aiRuntime.executor,
  };
}

export function getContainer(
  getCookie?: () => string | null,
  orgId?: string,
): ServiceContainer {
  const env = getEnv();
  if (env.APP_DATA_MODE === "mock") {
    if(mockRuntime.keptMockContainerVersion!==2) {
      mockRuntime.keptMockContainer=buildMockContainer();
      mockRuntime.keptMockContainerVersion=2;
    }
    mockRuntime.keptMockContainer ??= buildMockContainer();
    return mockRuntime.keptMockContainer;
  }
  // For Postgres mode, always create a fresh container per request
  // to ensure the cookie getter is correctly scoped
  return buildPostgresContainer(getCookie, orgId);
}

export function resetContainer(): void {
  delete mockRuntime.keptMockContainer;
}

/**
 * Execute `fn` with a service container and the given org context active.
 *
 * This is the correct way to use repositories with RLS. The org context
 * is preserved across all `await` boundaries within `fn`.
 */
export function withContainer<T>(
  getCookie: (() => string | null) | undefined,
  orgId: string,
  fn: (container: ServiceContainer) => Promise<T> | T,
): Promise<T> | T {
  const container = getContainer(getCookie, orgId);
  return withOrgContext(orgId, () => fn(container));
}
