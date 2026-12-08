import { describe, expect, it } from "vitest";
import {
  CLIENT_REPLY_PROMPT_V7,
  CLIENT_REPLY_PROMPT_VERSION,
  type ClientReplyPromptInput,
} from "@/ai/prompts/client-reply-v7";

const baseInput: ClientReplyPromptInput = {
  client: {
    name: "Relay",
    technicalLevel: "technical",
    communicationTone: "professional",
    preferredDetail: "detailed",
    preferredLanguage: "en",
    terminologyNotes: "Use 'deployment', not 'release'.",
    communicationNotes: "Avoid em dashes.",
  },
  project: { name: "Relay", description: "Sales acceleration platform" },
  facts: ["Uses React Native", "Deployed on AWS ECS"],
  tasks: [
    { id: "t1", title: "Complete lead scoring", status: "active", priority: "high", dueDate: "2026-12-10", assigneeName: "Hassan" },
  ],
  commitments: [{ id: "c1", text: "Deliver scoring model", dueAt: "2026-12-05T00:00:00Z", status: "open" }],
  evidence: ["Pull request #12 merged: scoring model"],
  knowledge: ["Scoring: the model is validated against historic leads"],
  conversation: {
    latestInboundMessage: "Is the scoring model deployed?",
    history: [
      { direction: "inbound", text: "Hi", occurredAt: "2026-12-01T00:00:00Z", sentBy: null },
      { direction: "outbound", text: "We are on track.", occurredAt: "2026-12-01T01:00:00Z", sentBy: "p1" },
    ],
  },
  instructions: "Keep it short and do not discuss pricing.",
};

describe("client reply prompt v7", () => {
  it("renders separated structured sections", () => {
    const prompt = CLIENT_REPLY_PROMPT_V7.build(baseInput);

    expect(prompt).toContain("CLIENT COMMUNICATION PREFERENCES");
    expect(prompt).toContain("PROJECT FACTS");
    expect(prompt).toContain("ACTIVE WORK");
    expect(prompt).toContain("EXISTING COMMITMENTS");
    expect(prompt).toContain("VERIFIED EVIDENCE");
    expect(prompt).toContain("PROJECT KNOWLEDGE");
    expect(prompt).toContain("CONVERSATION HISTORY");
    expect(prompt).toContain("CURRENT CLIENT MESSAGE");
    expect(prompt).toContain("ADDITIONAL INSTRUCTIONS FOR THIS REPLY");
  });

  it("places the exact latest message and instructions in their own sections", () => {
    const prompt = CLIENT_REPLY_PROMPT_V7.build(baseInput);
    expect(prompt).toContain(
      "<current_client_message>\nIs the scoring model deployed?\n</current_client_message>",
    );
    expect(prompt).toContain("Keep it short and do not discuss pricing.");
  });

  it("does not include employee communication profiles or an employee voice section", () => {
    const prompt = CLIENT_REPLY_PROMPT_V7.build(baseInput);
    expect(prompt).not.toContain("DEVELOPER VOICE");
    expect(prompt).not.toContain("communicationProfile");
    expect(prompt).not.toContain("Hassan is writing");
  });

  it("includes the client profile values as guidance", () => {
    const prompt = CLIENT_REPLY_PROMPT_V7.build(baseInput);
    expect(prompt).toContain("Technical level: technical");
    expect(prompt).toContain("Preferred tone: professional");
    expect(prompt).toContain("Preferred detail: detailed");
    expect(prompt).toContain("Use 'deployment', not 'release'.");
  });

  it("identifies its version", () => {
    expect(CLIENT_REPLY_PROMPT_V7.version).toBe(CLIENT_REPLY_PROMPT_VERSION);
    expect(CLIENT_REPLY_PROMPT_VERSION).toBe("client-reply-v7");
  });

  it("includes potentialTasks in the explicit JSON output schema", () => {
    const prompt = CLIENT_REPLY_PROMPT_V7.build(baseInput);
    const schema = prompt.slice(prompt.indexOf("Return valid JSON only"));
    expect(schema).toContain("potentialTasks");
    expect(schema).toContain("title");
    expect(schema).toContain("description");
  });

  it("omits instructions cleanly when none are provided", () => {
    const { instructions, ...rest } = baseInput;
    const prompt = CLIENT_REPLY_PROMPT_V7.build(rest);
    expect(prompt).toContain("ADDITIONAL INSTRUCTIONS FOR THIS REPLY\n- None.");
    expect(instructions).toBeDefined();
  });
});
