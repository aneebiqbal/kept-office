import { describe, expect, it } from "vitest";
import { buildClientReplyContext } from "@/application/client-reply-context";
import type { Repositories } from "@/application/services";
import { MockProjectRepository } from "@/infrastructure/repositories/mock/project";
import { MockClientRepository } from "@/infrastructure/repositories/mock/client";
import { MockTaskRepository } from "@/infrastructure/repositories/mock/task";
import { MockPersonRepository } from "@/infrastructure/repositories/mock/person";
import { MockCommitmentRepository } from "@/infrastructure/repositories/mock/commitment";
import { MockEventRepository } from "@/infrastructure/repositories/mock/event";
import { MockKnowledgeRepository } from "@/infrastructure/repositories/mock/knowledge";
import { MockOrganizationAiRepository } from "@/infrastructure/repositories/mock/organization-ai";
import { MockGitHubRepository } from "@/infrastructure/repositories/mock/github";
import { MockKnowledgeMaintenanceRepository } from "@/infrastructure/repositories/mock/knowledge-maintenance";
import { MockMessageRepository } from "@/infrastructure/repositories/mock/message";
import {
  SEED_PROJECT_RELAY,
  SEED_PROJECT_UVEL,
  SEED_CLIENT_RELAY,
  SEED_ORG_ID,
} from "@/mocks/seeds/seed-ids";

function repos(): Repositories {
  return {
    projects: new MockProjectRepository(),
    clients: new MockClientRepository(),
    tasks: new MockTaskRepository(),
    people: new MockPersonRepository(),
    commitments: new MockCommitmentRepository(),
    events: new MockEventRepository(),
    knowledge: new MockKnowledgeRepository(),

    organizationAi: new MockOrganizationAiRepository(),
    github: new MockGitHubRepository(),
    knowledgeMaintenance: new MockKnowledgeMaintenanceRepository(),
    messages: new MockMessageRepository(),
  } as unknown as Repositories;
}

describe("buildClientReplyContext", () => {
  it("loads the stored client communication profile", async () => {
    const context = await buildClientReplyContext(
      repos(),
      SEED_PROJECT_RELAY,
      "What is the status of the lead scoring work?",
    );

    expect(context.client.name).toBe("Relay");
    expect(context.client.technicalLevel).toBe("technical");
    expect(context.client.communicationTone).toBe("professional");
    expect(context.client.preferredDetail).toBe("detailed");
    expect(context.client.preferredLanguage).toBe("en");
  });

  it("passes the exact inbound message separately from history", async () => {
    const latest = "Please confirm the deployment is live.";
    const context = await buildClientReplyContext(repos(), SEED_PROJECT_RELAY, latest);

    expect(context.conversation.latestInboundMessage).toBe(latest);
    expect(context.conversation.history.some((m) => m.text === latest)).toBe(false);
  });

  it("returns conversation history in chronological order", async () => {
    const context = await buildClientReplyContext(repos(), SEED_PROJECT_RELAY, "status?");
    const times = context.conversation.history.map((m) => new Date(m.occurredAt).getTime());
    const sorted = [...times].sort((a, b) => a - b);
    expect(times).toEqual(sorted);
  });

  it("excludes messages that belong to a different client on the same project", async () => {
    const repositories = repos();
    await repositories.messages.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      clientId: "b0000000-0000-0000-0000-000000000099",
      direction: "inbound",
      channel: "email",
      text: "Confidential message from another client",
      sentBy: null,
    });

    const context = await buildClientReplyContext(repos(), SEED_PROJECT_RELAY, "status?");
    expect(
      context.conversation.history.some((m) => m.text.includes("another client")),
    ).toBe(false);
    expect(context.client.name).toBe("Relay");
    expect(SEED_CLIENT_RELAY).toBeTruthy();
  });

  it("handles empty knowledge and facts safely", async () => {
    const repositories = repos();
    const context = await buildClientReplyContext(
      repositories,
      SEED_PROJECT_UVEL,
      "Is the SSO fix verified?",
    );
    expect(Array.isArray(context.knowledge)).toBe(true);
    expect(Array.isArray(context.facts)).toBe(true);
    expect(Array.isArray(context.evidence)).toBe(true);
  });
});
