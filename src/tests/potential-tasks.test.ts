import { describe, expect, it, vi } from "vitest";
import {
  RouterAiService,
  sanitizePotentialTasks,
} from "@/infrastructure/ai/router-ai-service";
import { AiRouter } from "@/infrastructure/ai/router";
import { MockAiService } from "@/infrastructure/ai/mock/mock-ai";
import type { DraftReplyInput } from "@/infrastructure/ai/contracts/ai";

const baseInput = {
  client: {
    name: "Relay",
    technicalLevel: "technical",
    communicationTone: "professional",
    preferredDetail: "detailed",
    preferredLanguage: "en",
    terminologyNotes: null,
    communicationNotes: null,
  },
  project: { name: "Relay", description: null },
  facts: [],
  tasks: [],
  commitments: [],
  evidence: [],
  knowledge: [],
  conversation: { latestInboundMessage: "Hi", history: [] },
} as DraftReplyInput;

describe("sanitizePotentialTasks", () => {
  it("keeps valid suggestions and trims them", () => {
    expect(
      sanitizePotentialTasks([
        { title: "  Add revenue widget  ", description: "  Show monthly revenue.  " },
      ]),
    ).toEqual([{ title: "Add revenue widget", description: "Show monthly revenue." }]);
  });

  it("drops items with an empty title or description", () => {
    expect(
      sanitizePotentialTasks([
        { title: "", description: "Valid description" },
        { title: "Valid title", description: "" },
        { title: "  ", description: "  " },
        { title: "Keep me", description: "Because I am complete" },
      ]),
    ).toEqual([{ title: "Keep me", description: "Because I am complete" }]);
  });

  it("ignores non-object and malformed entries", () => {
    expect(
      sanitizePotentialTasks([
        null,
        "text",
        42,
        { title: 7, description: "x" },
        { title: "Ok", description: "Fine" },
      ]),
    ).toEqual([{ title: "Ok", description: "Fine" }]);
  });

  it("returns an empty array for missing or non-array input", () => {
    expect(sanitizePotentialTasks(undefined)).toEqual([]);
    expect(sanitizePotentialTasks(null)).toEqual([]);
    expect(sanitizePotentialTasks("nope")).toEqual([]);
    expect(sanitizePotentialTasks({})).toEqual([]);
    expect(sanitizePotentialTasks([])).toEqual([]);
  });

  it("caps the number of suggestions", () => {
    const many = Array.from({ length: 8 }, (_, i) => ({
      title: `Task ${i}`,
      description: `Description ${i}`,
    }));
    expect(sanitizePotentialTasks(many)).toHaveLength(5);
  });
});

describe("draftClientReply potential tasks", () => {
  function serviceReturning(data: Record<string, unknown>) {
    const router = new AiRouter({});
    vi.spyOn(router, "generateStructured").mockResolvedValue({
      data,
      inputTokens: 1,
      outputTokens: 1,
      model: "test",
      provider: "longcat",
    } as unknown as Awaited<ReturnType<typeof router.generateStructured>>);
    return new RouterAiService(router);
  }

  it("returns sanitized potential tasks alongside the existing reply fields", async () => {
    const service = serviceReturning({
      reply: "Here is the update.",
      messageType: "STATUS_REQUEST",
      confidence: "high",
      potentialTasks: [
        { title: "Fix export", description: "Export button does not download." },
        { title: "", description: "Should be dropped" },
      ],
    });

    const result = await service.draftClientReply(baseInput);
    expect(result.draftText).toBe("Here is the update.");
    expect(result.messageType).toBe("STATUS_REQUEST");
    expect(result.confidence).toBe("high");
    expect(result.potentialTasks).toEqual([
      { title: "Fix export", description: "Export button does not download." },
    ]);
  });

  it("returns an empty array when the AI omits potentialTasks", async () => {
    const service = serviceReturning({
      reply: "Hello",
      messageType: "GREETING",
      confidence: "high",
    });
    const result = await service.draftClientReply(baseInput);
    expect(result.potentialTasks).toEqual([]);
    expect(result.draftText).toBe("Hello");
  });

  it("does not let malformed suggestions break the reply", async () => {
    const service = serviceReturning({
      reply: "Hello",
      messageType: "GREETING",
      confidence: "high",
      potentialTasks: "not-an-array",
    });
    const result = await service.draftClientReply(baseInput);
    expect(result.draftText).toBe("Hello");
    expect(result.potentialTasks).toEqual([]);
  });
});

describe("MockAiService potential tasks", () => {
  it("returns a deterministic suggestion for an actionable login message", async () => {
    const mock = new MockAiService();
    const result = await mock.draftClientReply({
      ...baseInput,
      conversation: { latestInboundMessage: "Login still loops after OTP.", history: [] },
    });
    expect(result.potentialTasks).toEqual([
      {
        title: "Fix OTP login loop",
        description: "Investigate and resolve the login loop reported by the client.",
      },
    ]);
  });

  it("returns no suggestions for a non-actionable message", async () => {
    const mock = new MockAiService();
    const result = await mock.draftClientReply({
      ...baseInput,
      conversation: { latestInboundMessage: "Thanks for the update.", history: [] },
    });
    expect(result.potentialTasks).toEqual([]);
  });
});
