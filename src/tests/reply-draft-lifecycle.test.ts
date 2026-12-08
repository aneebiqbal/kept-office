import { describe, expect, it } from "vitest";
import { MockMessageRepository } from "@/infrastructure/repositories/mock/message";
import { SEED_ORG_ID, SEED_PROJECT_RELAY } from "@/mocks/seeds/seed-ids";

describe("reply draft lifecycle", () => {
  it("keeps version history and returns the current non-superseded draft", async () => {
    const repo = new MockMessageRepository();
    const inbound = await repo.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      clientId: "b0000000-0000-0000-0000-000000000001",
      direction: "inbound",
      channel: "email",
      text: "Status?",
      sentBy: null,
    });

    const v1 = await repo.createReplyDraft({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      inboundMessageId: inbound.id,
      developerId: "a0000000-0000-0000-0000-000000000011",
      draftText: "First draft",
      instructions: "Keep it short",
      version: 1,
    });
    await repo.updateReplyDraft(v1.id, { supersededAt: new Date() });

    const v2 = await repo.createReplyDraft({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      inboundMessageId: inbound.id,
      developerId: "a0000000-0000-0000-0000-000000000011",
      draftText: "Second draft",
      instructions: "Keep it short",
      version: 2,
    });

    const current = await repo.getReplyDraftByMessage(inbound.id);
    expect(current?.id).toBe(v2.id);
    expect(current?.version).toBe(2);

    const history = await repo.listReplyDraftsForMessage(inbound.id);
    expect(history.map((d) => d.version)).toEqual([1, 2]);
  });

  it("records the sent outbound message and links the draft", async () => {
    const repo = new MockMessageRepository();
    const inbound = await repo.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      clientId: "b0000000-0000-0000-0000-000000000001",
      direction: "inbound",
      channel: "email",
      text: "Status?",
      sentBy: null,
    });
    const draft = await repo.createReplyDraft({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      inboundMessageId: inbound.id,
      developerId: "a0000000-0000-0000-0000-000000000011",
      draftText: "Here is the update",
    });

    const outbound = await repo.create({
      orgId: SEED_ORG_ID,
      projectId: SEED_PROJECT_RELAY,
      clientId: "b0000000-0000-0000-0000-000000000001",
      direction: "outbound",
      channel: "email",
      text: "Here is the update",
      sentBy: "a0000000-0000-0000-0000-000000000011",
      inboundMessageId: inbound.id,
    });

    await repo.updateReplyDraft(draft.id, {
      status: "sent",
      finalText: outbound.text,
      sentMessageId: outbound.id,
    });

    const updated = await repo.getReplyDraft(draft.id);
    expect(updated?.status).toBe("sent");
    expect(updated?.finalText).toBe("Here is the update");
    expect(updated?.sentMessageId).toBe(outbound.id);
  });
});
