import { describe, it, expect } from "vitest";
import { analyzeClientMessage } from "@/ai/message-analyzer";
import { validateCoverage } from "@/ai/coverage-validator";

describe("Message Analysis", () => {
  it("extracts all items from Jose's multi-part message", () => {
    const message = `Hi Fizza, thanks for the updates. You have now Admin access so you can add the privacy section. While you're in there, can you also add a required "Vehicle Registration Expiration Date" field to the driver application form in Fluent Forms and map it to vehicle_registration_expiry? On the PR: the camelCase fix is good, but vehicle_registration_expiry can't be optional. We need it to know when drivers' registrations are about to expire. Can you put that one back to required? The other optional fields are fine for now. Once the form field is live and the PR is updated, I'll merge. Also, can you add vehicle registration to the same expiration reminders we use for HIPAA and the other certifications, so drivers get a notice about a week before it expires and the day it expires?`;

    const result = analyzeClientMessage(message, "MULTIPLE_REQUESTS");
    expect(result.items.length).toBeGreaterThanOrEqual(5);
    expect(result.complexity).toBe("complex");
    expect(result.requiresChecklist).toBe(true);
  });

  it("classifies simple greeting as simple", () => {
    const result = analyzeClientMessage("Hello Zaira", "GREETING");
    expect(result.complexity).toBe("simple");
    expect(result.items.length).toBe(0);
  });

  it("detects moderate complexity for 2-3 requests", () => {
    const message = "Can you fix the login bug and add password reset?";
    const result = analyzeClientMessage(message, "MULTIPLE_REQUESTS");
    expect(result.complexity).toBe("moderate");
    expect(result.items.length).toBeGreaterThanOrEqual(1);
  });
});

describe("Coverage Validation", () => {
  it("passes when all required items are addressed", () => {
    const message = `Hi Fizza, thanks for the updates. You have now Admin access so you can add the privacy section. While you're in there, can you also add a required "Vehicle Registration Expiration Date" field to the driver application form in Fluent Forms and map it to vehicle_registration_expiry? On the PR: the camelCase fix is good, but vehicle_registration_expiry can't be optional. We need it to know when drivers' registrations are about to expire. Can you put that one back to required? The other optional fields are fine for now. Once the form field is live and the PR is updated, I'll merge. Also, can you add vehicle registration to the same expiration reminders we use for HIPAA and the other certifications, so drivers get a notice about a week before it expires and the day it expires?`;

    const analysis = analyzeClientMessage(message, "MULTIPLE_REQUESTS");

    const goodReply = `Hi Jose, I'll add the privacy section now that I have Admin access, then add the required Vehicle Registration Expiration Date field in Fluent Forms and map it to vehicle_registration_expiry. I'll also put vehicle_registration_expiry back to required in the PR and add it to the existing expiration reminder flow, with the 7-day warning and same-day handling. Once the form and PR are updated, I'll verify the live flow and send you the final status for review.`;

    const coverage = validateCoverage(goodReply, analysis.items);
    expect(coverage.score).toBeGreaterThanOrEqual(0.7);
    expect(coverage.isComplete || coverage.score >= 0.7).toBe(true);
  });

  it("fails when reply misses required items", () => {
    const message = `Can you add a required email field to the contact form and also update the footer copyright?`;
    const analysis = analyzeClientMessage(message, "FEATURE_REQUEST");

    const badReply = `Hi, I'll look into this and get back to you.`;
    const coverage = validateCoverage(badReply, analysis.items);
    expect(coverage.isComplete).toBe(false);
    expect(coverage.missing.length).toBeGreaterThan(0);
  });

  it("passes for simple greeting with no items", () => {
    const analysis = analyzeClientMessage("Hello Zaira", "GREETING");
    const reply = `Hi Joseph, good to hear from you. How can I help?`;
    const coverage = validateCoverage(reply, analysis.items);
    expect(coverage.isComplete).toBe(true);
    expect(coverage.score).toBe(1);
  });

  it("detects missing items from incomplete reply", () => {
    const message = `Can you fix the login bug, add password reset, and deploy to staging?`;
    const analysis = analyzeClientMessage(message, "MULTIPLE_REQUESTS");

    // Only addresses login, misses password reset and staging
    const incompleteReply = `Hi, I'll fix the login bug now.`;
    const coverage = validateCoverage(incompleteReply, analysis.items);
    expect(coverage.isComplete).toBe(false);
    expect(coverage.missing.length).toBeGreaterThan(0);
  });
});

describe("Mock AI Multi-Part Reply", () => {
  it("generates multi-item reply when coverage items are provided", async () => {
    const { MockAiService } = await import("@/infrastructure/ai/mock/mock-ai");
    const mock = new MockAiService();
    const result = await mock.draftClientReply({
      client: { name: "Jose", technicalLevel: "moderate", communicationTone: "professional", preferredDetail: "balanced", preferredLanguage: "en", terminologyNotes: null, communicationNotes: null },
      project: { name: "Mythos", description: null },
      facts: [],
      tasks: [],
      commitments: [],
      evidence: [],
      knowledge: [],
      conversation: { latestInboundMessage: "Add the privacy section, add vehicle registration field, update PR, add reminders", history: [] },
      coverageItems: [
        { id: "access-1", type: "access_update", text: "Admin access now available" },
        { id: "page-1", type: "page_change", text: "Add privacy section" },
        { id: "field-1", type: "form_field", text: "Add Vehicle Registration Expiration Date field in Fluent Forms" },
        { id: "mapping-1", type: "data_mapping", text: "Map it to vehicle_registration_expiry" },
        { id: "validation-1", type: "validation_change", text: "Put vehicle_registration_expiry back to required" },
        { id: "pr-1", type: "pr_update", text: "Update PR" },
        { id: "reminder-1", type: "reminder_logic", text: "Add vehicle registration to expiration reminders" },
      ],
    });
    expect(result.draftText.length).toBeGreaterThan(100);
    expect(result.draftText).toContain("section");
    expect(result.draftText.toLowerCase()).toContain("reminder");
  });

  it("keeps simple greeting brief", async () => {
    const { MockAiService } = await import("@/infrastructure/ai/mock/mock-ai");
    const mock = new MockAiService();
    const result = await mock.draftClientReply({
      client: { name: "Zaira", technicalLevel: "moderate", communicationTone: "professional", preferredDetail: "balanced", preferredLanguage: "en", terminologyNotes: null, communicationNotes: null },
      project: { name: "Mythos", description: null },
      facts: [],
      tasks: [],
      commitments: [],
      evidence: [],
      knowledge: [],
      conversation: { latestInboundMessage: "Hello Zaira", history: [] },
      coverageItems: [],
    });
    expect(result.draftText.length).toBeLessThan(80);
  });

  it("mentions active task when no coverage items", async () => {
    const { MockAiService } = await import("@/infrastructure/ai/mock/mock-ai");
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
      coverageItems: [],
    });
    expect(result.draftText).toContain("Complete authentication module");
  });
});
