import { describe, it, expect } from "vitest";
import { CLAIM_SAFETY_PROMPT } from "@/ai/prompts/claim-safety-v1";
import { REPLY_DRAFT_PROMPT } from "@/ai/prompts/reply-draft-v1";
import { DAY_CLOSE_ASSIST_PROMPT } from "@/ai/prompts/day-close-assist-v1";

describe("Prompt Registry", () => {
  it("builds reply draft prompt with all context", () => {
    const prompt = REPLY_DRAFT_PROMPT.build({
      developerName: "Hassan",
      clientName: "Sarah",
      projectFacts: ["Next.js app", "Postgres DB"],
      openCommitments: ["Deploy by Friday"],
      recentEvents: ["PR #123 merged"],
      communicationProfile: { tone: "direct" },
      clientMessage: "When will this be done?",
    });

    expect(prompt).toContain("Hassan");
    expect(prompt).toContain("Next.js app");
    expect(prompt).toContain("Deploy by Friday");
    expect(prompt).toContain("PR #123 merged");
    expect(prompt).toContain("When will this be done?");
    expect(prompt).toContain("CRITICAL CLAIM RULES");
  });

  it("builds claim safety prompt with JSON format", () => {
    const prompt = CLAIM_SAFETY_PROMPT.build({
      projectFacts: ["React frontend"],
      recentEvents: ["PR opened"],
      openCommitments: [],
      draft: "I fixed the bug and deployed it.",
    });

    expect(prompt).toContain("fixed");
    expect(prompt).toContain("deployed");
    expect(prompt).toContain("JSON");
    expect(prompt).toContain("INFORMATIONAL");
    expect(prompt).toContain("VERIFIABLE");
    expect(prompt).toContain("COMMITMENT");
  });

  it("builds day close assist prompt", () => {
    const prompt = DAY_CLOSE_ASSIST_PROMPT.build({
      responsibilityTitle: "Lead scoring",
      lastCheckpointNote: "Working on model",
      githubEvents: ["PR #45 opened: Improve accuracy"],
      communicationProfile: {},
    });

    expect(prompt).toContain("Lead scoring");
    expect(prompt).toContain("Working on model");
    expect(prompt).toContain("PR #45");
  });

  it("prompts contain correct version", () => {
    expect(REPLY_DRAFT_PROMPT.version).toBe("reply-draft-v1");
    expect(CLAIM_SAFETY_PROMPT.version).toBe("claim-safety-v1");
    expect(DAY_CLOSE_ASSIST_PROMPT.version).toBe("day-close-assist-v1");
  });
});

describe("Claim Safety Parsing", () => {
  it("parses valid JSON output", () => {
    const raw = JSON.stringify({
      flags: [
        { claim: "fixed the bug", class: "verifiable", evidence_found: false, evidence_refs: [] },
        { claim: "will deploy tomorrow", class: "commitment", evidence_found: false, evidence_refs: [] },
      ],
      candidate_commitments: [
        { text: "will deploy tomorrow", due_at: null, source_phrase: "will deploy tomorrow" },
      ],
    });

    const json = JSON.parse(raw);
    expect(json.flags).toHaveLength(2);
    expect(json.flags[0].class).toBe("verifiable");
    expect(json.flags[1].class).toBe("commitment");
    expect(json.candidate_commitments).toHaveLength(1);
  });

  it("handles malformed JSON gracefully", () => {
    const raw = "not valid json";
    let result: { flags: unknown[] } = { flags: [] };

    try {
      result = JSON.parse(raw);
    } catch {
      result = { flags: [] };
    }

    expect(result.flags).toHaveLength(0);
  });

  it("handles empty flags array", () => {
    const raw = JSON.stringify({ flags: [], candidate_commitments: [] });
    const json = JSON.parse(raw);
    expect(json.flags).toHaveLength(0);
  });
});
