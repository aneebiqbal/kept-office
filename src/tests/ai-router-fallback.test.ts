import { afterEach, describe, expect, it, vi } from "vitest";
import { AiRouter, LongCatProvider } from "@/infrastructure/ai/router";
import { RouterAiService } from "@/infrastructure/ai/router-ai-service";
import type { DraftReplyInput } from "@/infrastructure/ai/contracts/ai";
import type { OpenAiProvider } from "@/infrastructure/ai/openai-provider";
import type {
  AiProvider,
  AiProviderResult,
  AiProviderStructuredResult,
} from "@/infrastructure/ai/provider";

function provider(name: string, outcome: "ok" | "fail" = "ok"): AiProvider {
  return {
    name,
    generateText: (async (): Promise<AiProviderResult> => {
      if (outcome === "fail") throw new Error(`${name} unavailable`);
      return { text: "ok", inputTokens: 1, outputTokens: 1, model: name, provider: name };
    }) as AiProvider["generateText"],
    generateStructured: (async (): Promise<AiProviderStructuredResult<unknown>> => {
      if (outcome === "fail") throw new Error(`${name} unavailable`);
      return {
        data: { reply: "ok", messageType: "OTHER", confidence: "high" },
        inputTokens: 1,
        outputTokens: 1,
        model: name,
        provider: name,
      };
    }) as AiProvider["generateStructured"],
  } as unknown as AiProvider;
}

describe("AiRouter provider fallback", () => {
  it("falls back to a configured provider when the primary is unregistered", async () => {
    const longcat = provider("longcat") as unknown as InstanceType<typeof LongCatProvider>;
    const router = new AiRouter({ longcat });
    const result = await router.generateStructured("CLIENT_REPLY", "prompt");
    expect(result.provider).toBe("longcat");
  });

  it("falls back when the primary is registered but fails", async () => {
    const openai = provider("openai", "fail") as unknown as OpenAiProvider;
    const longcat = provider("longcat") as unknown as InstanceType<typeof LongCatProvider>;
    const router = new AiRouter({ openai, longcat });
    const result = await router.generateStructured("CLIENT_REPLY", "prompt");
    expect(result.provider).toBe("longcat");
  });

  it("throws a clear error when neither provider is configured", async () => {
    const router = new AiRouter({});
    await expect(router.generateStructured("CLIENT_REPLY", "prompt")).rejects.toThrow(
      /not configured/,
    );
  });
});

describe("LongCat structured parsing", () => {
  const originalFetch = globalThis.fetch;

  function mockLongCat(content: string) {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content, reasoning_content: "" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
        }),
        { status: 200 },
      )) as unknown as typeof fetch;
  }

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function provider() {
    return new LongCatProvider("test-key", "https://example.test/v1", "LongCat-2.0", 5000);
  }

  it("extracts the reply from valid JSON content", async () => {
    mockLongCat(JSON.stringify({ reply: "Hello there", messageType: "GREETING", confidence: "high" }));
    const result = await provider().generateStructured<{ reply: string }>("prompt");
    expect(result.data.reply).toBe("Hello there");
  });

  it("throws a clear error on empty content instead of returning an empty reply", async () => {
    mockLongCat("");
    await expect(provider().generateStructured("prompt")).rejects.toThrow(/empty response/);
  });

  it("throws a clear error on non-JSON content", async () => {
    mockLongCat("I cannot answer that.");
    await expect(provider().generateStructured("prompt")).rejects.toThrow(/not valid JSON/);
  });

  it("extracts JSON embedded in surrounding text", async () => {
    mockLongCat('Here you go:\n{"reply":"Hi","messageType":"GREETING","confidence":"high"}\n');
    const result = await provider().generateStructured<{ reply: string }>("prompt");
    expect(result.data.reply).toBe("Hi");
  });

  it("disables LongCat reasoning when thinking is false", async () => {
    let captured: Record<string, unknown> | null = null;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      captured = JSON.parse(String(init.body));
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"reply":"Hi","messageType":"GREETING","confidence":"high"}' } }],
          usage: { prompt_tokens: 1, completion_tokens: 1 },
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    await provider().generateStructured("prompt", { thinking: false });
    expect(captured).not.toBeNull();
    expect(captured!.chat_template_kwargs).toEqual({ thinking: false });
  });

  it("omits chat_template_kwargs when thinking is not specified", async () => {
    let captured: Record<string, unknown> | null = null;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      captured = JSON.parse(String(init.body));
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"reply":"Hi","messageType":"GREETING","confidence":"high"}' } }],
          usage: { prompt_tokens: 1, completion_tokens: 1 },
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    await provider().generateStructured("prompt");
    expect(captured).not.toBeNull();
    expect(captured).not.toHaveProperty("chat_template_kwargs");
  });
});

describe("draft reply validation", () => {
  const baseInput = {
    client: { name: "Relay", technicalLevel: "technical", communicationTone: "professional", preferredDetail: "detailed", preferredLanguage: "en", terminologyNotes: null, communicationNotes: null },
    project: { name: "Relay", description: null },
    facts: [],
    tasks: [],
    commitments: [],
    evidence: [],
    knowledge: [],
    conversation: { latestInboundMessage: "Hi", history: [] },
  } as DraftReplyInput;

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

  it("rejects a missing messageType", async () => {
    const service = serviceReturning({ reply: "Hello", messageType: "", confidence: "high" });
    await expect(service.draftClientReply(baseInput)).rejects.toThrow(/messageType/);
  });

  it("rejects an invalid confidence", async () => {
    const service = serviceReturning({ reply: "Hello", messageType: "GREETING", confidence: "certain" });
    await expect(service.draftClientReply(baseInput)).rejects.toThrow(/confidence/);
  });

  it("rejects an empty reply", async () => {
    const service = serviceReturning({ reply: "   ", messageType: "GREETING", confidence: "high" });
    await expect(service.draftClientReply(baseInput)).rejects.toThrow(/empty/);
  });

  it("accepts a complete response", async () => {
    const service = serviceReturning({ reply: "Hello there", messageType: "GREETING", confidence: "high" });
    await expect(service.draftClientReply(baseInput)).resolves.toMatchObject({
      draftText: "Hello there",
      messageType: "GREETING",
      confidence: "high",
    });
  });
});
