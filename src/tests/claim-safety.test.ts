import { describe, it, expect, vi } from "vitest";
import { RouterAiService } from "@/infrastructure/ai/router-ai-service";
import type { AiRouter } from "@/infrastructure/ai/router";

function makeService(claims: unknown) {
  const generateStructured = vi.fn().mockResolvedValue({
    data: { claims },
    inputTokens: 0,
    outputTokens: 0,
    model: "test",
    provider: "test",
  });
  const router = { generateStructured } as unknown as AiRouter;
  return new RouterAiService(router);
}

describe("RouterAiService.checkClaimSafety", () => {
  it("maps the prompt's text field to the claim description", async () => {
    const service = makeService([
      { text: "I'll keep you posted on my progress", type: "COMMITMENT", supported: false },
      { text: "I'll start working on the partner registration flow", type: "INTENTION", supported: false },
      { text: "The integration is complete", type: "FACT", supported: true },
    ]);

    const result = await service.checkClaimSafety({ draftText: "draft", projectFacts: [] });

    expect(result.flags).toHaveLength(3);
    expect(result.flags[0]).toEqual({
      claim: "I'll keep you posted on my progress",
      class: "commitment",
      evidenceFound: false,
      evidenceRefs: [],
    });
    expect(result.flags[1]).toEqual({
      claim: "I'll start working on the partner registration flow",
      class: "informational",
      evidenceFound: false,
      evidenceRefs: [],
    });
    expect(result.flags[2]).toEqual({
      claim: "The integration is complete",
      class: "verifiable",
      evidenceFound: true,
      evidenceRefs: [],
    });
  });

  it("falls back to an empty description for malformed entries", async () => {
    const service = makeService([
      { type: "COMMITMENT", supported: false },
      { text: "   ", type: "FACT", supported: true },
      { text: 42, type: "COMMITMENT", supported: false },
    ]);

    const result = await service.checkClaimSafety({ draftText: "draft", projectFacts: [] });

    expect(result.flags).toHaveLength(3);
    expect(result.flags.map((f) => f.claim)).toEqual(["", "", ""]);
  });

  it("returns no flags when the AI response has no claims array", async () => {
    const service = makeService(undefined);

    const result = await service.checkClaimSafety({ draftText: "draft", projectFacts: [] });

    expect(result.flags).toEqual([]);
  });
});
