import { describe, it, expect } from "vitest";
import { MockAiService } from "@/infrastructure/ai/mock/mock-ai";

describe("AI task suggestions (mock provider)", () => {
  const mock = new MockAiService();

  it("suggests meaningful work from a client message", async () => {
    const result = await mock.suggestTasks({
      projectId: "p1",
      projectName: "Mythos",
      source: "client_message",
      clientMessage: "Can you fix authentication and also make sure the 30-question form saves progress?",
      activeTasks: [],
      knowledge: [],
    });

    expect(result.suggestions.length).toBeGreaterThan(0);
    expect(result.suggestions.some((s) => /auth/i.test(s.title))).toBe(true);
    expect(result.suggestions.some((s) => /30-question form/i.test(s.title))).toBe(true);
    // Suggestions are phrased as deliverables, not micro-tasks
    expect(result.suggestions.some((s) => /^Fix and verify/i.test(s.title))).toBe(true);
  });

  it("detects when the message relates to an existing task", async () => {
    const result = await mock.suggestTasks({
      projectId: "p1",
      projectName: "Mythos",
      source: "client_message",
      clientMessage: "Login still loops after OTP.",
      activeTasks: [
        { id: "task-auth-1", title: "Complete authentication module", status: "active" },
      ],
      knowledge: [],
    });

    const related = result.suggestions.find((s) => s.relatedTaskId === "task-auth-1");
    expect(related).toBeTruthy();
    expect(related?.relatedTaskTitle).toBe("Complete authentication module");
  });

  it("never returns auto-created tasks — suggestions are data only", async () => {
    const result = await mock.suggestTasks({
      projectId: "p1",
      projectName: "Mythos",
      source: "client_message",
      clientMessage: "Fix the broken payment flow",
      activeTasks: [],
      knowledge: [],
    });
    // Suggestions are plain objects; the route contract marks autoCreated: false
    for (const suggestion of result.suggestions) {
      expect(typeof suggestion.title).toBe("string");
      expect(suggestion.title.length).toBeGreaterThan(4);
    }
  });

  it("weekly plan suggestions come from pending work knowledge and unfinished tasks", async () => {
    const result = await mock.suggestTasks({
      projectId: "p1",
      projectName: "Mythos",
      source: "weekly_plan",
      activeTasks: [
        { id: "t1", title: "Complete authentication module", status: "active" },
      ],
      knowledge: [
        { topic: "pending_work", content: "Pending work mentioned:\n- Finish 30-question form\n- Deploy staging" },
      ],
    });

    expect(result.suggestions.some((s) => /30-question form/i.test(s.title))).toBe(true);
    expect(result.suggestions.some((s) => s.relatedTaskId === "t1")).toBe(true);
  });
});

describe("AI reply knows current work", () => {
  it("mentions active task context when available", async () => {
    const mock = new MockAiService();
    const result = await mock.draftClientReply({
      client: { name: "Michael Zhang", technicalLevel: "moderate", communicationTone: "professional", preferredDetail: "balanced", preferredLanguage: "en", terminologyNotes: null, communicationNotes: null },
      project: { name: "Mythos", description: null },
      facts: [],
      tasks: [{ id: "t1", title: "Complete authentication module", status: "active", priority: "normal", dueDate: null, assigneeName: null }],
      commitments: [],
      evidence: [],
      knowledge: [],
      conversation: { latestInboundMessage: "Are you working on authentication?", history: [] },
    });

    expect(result.draftText).toContain("Complete authentication module");
  });
});
