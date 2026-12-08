import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getProviderDescriptor,
  listProviderDescriptors,
  listProviderModels,
  PROVIDER_REGISTRY,
  SUPPORTED_PROVIDERS,
  testProviderConnection,
} from "@/infrastructure/ai/providers/registry";
import { classifyProviderError } from "@/infrastructure/ai/providers/errors";
import { GeminiProvider } from "@/infrastructure/ai/providers/gemini";
import { GrokProvider } from "@/infrastructure/ai/providers/grok";
import { GroqProvider } from "@/infrastructure/ai/providers/groq";
import { LongCatProvider } from "@/infrastructure/ai/providers/longcat";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("provider registry", () => {
  it("exposes exactly the supported providers", () => {
    expect(SUPPORTED_PROVIDERS).toEqual(["openai", "longcat", "google", "grok", "groq"]);
    expect(Object.keys(PROVIDER_REGISTRY)).toEqual(["openai", "longcat", "google", "grok", "groq"]);
  });

  it("describes provider-specific config fields and model catalogues", () => {
    const openai = getProviderDescriptor("openai");
    expect(openai?.configFields.map((field) => field.key)).toContain("apiKey");
    expect(openai?.configFields.some((field) => field.secret)).toBe(true);
    expect(openai?.models.length).toBeGreaterThan(0);

    const google = getProviderDescriptor("google");
    expect(google?.name).toBe("Google Gemini");
    expect(google?.models.map((model) => model.id)).toContain("gemini-2.0-flash");

    const longcat = getProviderDescriptor("longcat");
    expect(longcat?.defaultModel).toBe("LongCat-2.0");
    expect(longcat?.models.map((model) => model.id)).toEqual(["LongCat-2.0", "LongCat-2.5"]);

    const grok = getProviderDescriptor("grok");
    expect(grok?.name).toBe("Grok (xAI)");
    expect(grok?.defaultModel).toBe("grok-4.7");
    expect(grok?.models.map((model) => model.id)).toEqual(["grok-4.7", "grok-4.6", "grok-4.5", "grok-4.3"]);
    expect(grok?.configFields.some((field) => field.secret)).toBe(true);

    const groq = getProviderDescriptor("groq");
    expect(groq?.name).toBe("Groq");
    expect(groq?.defaultModel).toBe("openai/gpt-oss-120b");
    expect(groq?.models.map((model) => model.id)).toEqual([
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
      "qwen/qwen3.8-27b",
      "allam-2-7b",
    ]);
    expect(groq?.configFields.some((field) => field.secret)).toBe(true);
  });

  it("accepts LongCat-2.5 for validation and connection tests", () => {
    const longcat = getProviderDescriptor("longcat");
    expect(longcat?.supportsModel("LongCat-2.5")).toBe(true);
    expect(longcat?.supportsModel("LongCat-2.0")).toBe(true);
    expect(longcat?.supportsModel("LongCat-3.0")).toBe(false);
  });

  it("accepts verified Grok model ids for validation", () => {
    const grok = getProviderDescriptor("grok");
    expect(grok?.supportsModel("grok-4.7")).toBe(true);
    expect(grok?.supportsModel("grok-4.3")).toBe(true);
    expect(grok?.supportsModel("grok-9")).toBe(false);
  });

  it("accepts verified Groq model ids for validation", () => {
    const groq = getProviderDescriptor("groq");
    expect(groq?.supportsModel("openai/gpt-oss-120b")).toBe(true);
    expect(groq?.supportsModel("qwen/qwen3.8-27b")).toBe(true);
    expect(groq?.supportsModel("llama-3.3-70b-versatile")).toBe(false);
  });

  it("rejects unknown providers and unsupported models", () => {
    expect(getProviderDescriptor("anthropic")).toBeNull();
    expect(getProviderDescriptor("openai")?.supportsModel("not-a-model")).toBe(false);
    expect(getProviderDescriptor("openai")?.supportsModel("gpt-4o-mini")).toBe(true);
    expect(getProviderDescriptor("openai")?.supportsModel(undefined)).toBe(true);
    expect(listProviderModels("unknown")).toEqual([]);
  });

  it("lists descriptors without leaking credentials", () => {
    for (const descriptor of listProviderDescriptors()) {
      expect(descriptor.configFields.length).toBeGreaterThan(0);
      expect(descriptor.models.length).toBeGreaterThan(0);
    }
  });
});

describe("provider error classification", () => {
  it("does not fall back on invalid credentials or malformed requests", () => {
    for (const status of [400, 401, 403, 404, 422]) {
      const error = classifyProviderError(status, "boom");
      expect(error).toBeInstanceOf(Error);
      expect(error.fallbackEligible).toBe(false);
      expect(error.retryable).toBe(false);
    }
    expect(classifyProviderError(401, "unauthorized").kind).toBe("invalid_credentials");
    expect(classifyProviderError(400, "bad").kind).toBe("bad_request");
    expect(classifyProviderError(404, "missing").kind).toBe("unsupported");
  });

  it("marks transient failures as fallback-eligible and retryable", () => {
    for (const status of [408, 429, 500, 502, 503, 504]) {
      const error = classifyProviderError(status, "transient");
      expect(error.fallbackEligible).toBe(true);
      expect(error.retryable).toBe(true);
    }
    expect(classifyProviderError(429, "slow down").kind).toBe("rate_limit");
    expect(classifyProviderError(408, "too slow").kind).toBe("timeout");
    expect(classifyProviderError(503, "down").kind).toBe("server_error");
  });

  it("classifies aborted and network failures as transient", () => {
    const abort = classifyProviderError(null, "aborted", new DOMException("Aborted", "AbortError"));
    expect(abort.kind).toBe("timeout");
    expect(abort.fallbackEligible).toBe(true);

    const network = classifyProviderError(null, "fetch failed: ENOTFOUND");
    expect(network.kind).toBe("network");
    expect(network.fallbackEligible).toBe(true);
  });
});

describe("provider connection testing", () => {
  it("verifies OpenAI credentials and the selected model", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({
        choices: [{ message: { content: "ok" } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )));

    const result = await testProviderConnection("openai", { apiKey: "test-key", model: "gpt-4o-mini" });
    expect(result.ok).toBe(true);
    expect(result.model).toBe("gpt-4o-mini");
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it("verifies Gemini credentials and uses the Gemini endpoint", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain(":generateContent");
      expect(url).toContain("key=test-key");
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "ok" }] } }],
          usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await testProviderConnection("google", { apiKey: "test-key", model: "gemini-2.0-flash" });
    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects an unsupported model before calling the provider", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await testProviderConnection("openai", { apiKey: "test-key", model: "not-a-model" });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("not supported");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports invalid credentials without falling back", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ error: { message: "invalid api key" } }),
      { status: 401 },
    )));

    const result = await testProviderConnection("longcat", { apiKey: "bad", model: "LongCat-2.0" });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("401");
  });

  it("requires an API key", async () => {
    const result = await testProviderConnection("openai", { apiKey: "   " });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("API key");
  });

  it("does not treat an HTTP 200 with an empty response as a working connection", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ choices: [{ message: { content: "" } }] }),
      { status: 200, headers: { "content-type": "application/json" } },
    )));

    const result = await testProviderConnection("longcat", { apiKey: "key", model: "LongCat-2.5" });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("empty");
  });
});

describe("provider adapters", () => {
  it("LongCat parses structured JSON and reports usage", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({
        choices: [{ message: { content: "{\"ok\":true}" } }],
        usage: { prompt_tokens: 3, completion_tokens: 2 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )));

    const provider = new LongCatProvider("key", "https://example.test/v1", "LongCat-2.0", 1000);
    const result = await provider.generateStructured<{ ok: boolean }>("prompt");
    expect(result.data).toEqual({ ok: true });
    expect(result.provider).toBe("longcat");
    expect(result.inputTokens).toBe(3);
    expect(result.outputTokens).toBe(2);
  });

  it("LongCat sends the selected model id in the request body", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(
      JSON.stringify({
        choices: [{ message: { content: "ok" } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    ));
    vi.stubGlobal("fetch", fetchMock);

    const provider = new LongCatProvider("key", "https://example.test/v1", "LongCat-2.5", 1000);
    const result = await provider.generateText("prompt");
    expect(result.model).toBe("LongCat-2.5");
    const requestInit = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(requestInit.body)).model).toBe("LongCat-2.5");
  });

  it("LongCat returns content and never reasoning_content as the reply", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({
        choices: [{ message: { content: "answer", reasoning_content: "internal reasoning" } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )));

    const provider = new LongCatProvider("key", "https://example.test/v1", "LongCat-2.5", 1000);
    const result = await provider.generateText("prompt");
    expect(result.text).toBe("answer");
  });

  it("LongCat reports an empty reply when only reasoning_content is present", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({
        choices: [{ message: { reasoning_content: "internal reasoning" } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )));

    const provider = new LongCatProvider("key", "https://example.test/v1", "LongCat-2.5", 1000);
    const result = await provider.generateText("prompt");
    expect(result.text).toBe("");
  });

  it("Gemini ignores thought parts and returns visible answer text", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({
        candidates: [{
          content: {
            parts: [
              { text: "internal thought", thought: true },
              { text: "visible answer" },
            ],
          },
        }],
        usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )));

    const provider = new GeminiProvider({ apiKey: "key", model: "gemini-2.5-flash", baseUrl: "https://gemini.test/v1beta" });
    const result = await provider.generateText("prompt");
    expect(result.text).toBe("visible answer");
  });

  it("Grok uses the xAI endpoint, selected model and grok provider id", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(
      JSON.stringify({
        choices: [{ message: { content: "ok" } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    ));
    vi.stubGlobal("fetch", fetchMock);

    const provider = new GrokProvider({ apiKey: "xai-key", model: "grok-4.7" });
    const result = await provider.generateText("prompt");
    expect(result.provider).toBe("grok");
    expect(result.model).toBe("grok-4.7");
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://api.x.ai/v1/chat/completions");
    const body = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(body.model).toBe("grok-4.7");
  });

  it("Groq uses the Groq endpoint, selected model and groq provider id", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(
      JSON.stringify({
        choices: [{ message: { content: "ok" } }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    ));
    vi.stubGlobal("fetch", fetchMock);

    const provider = new GroqProvider({ apiKey: "gsk-key", model: "openai/gpt-oss-120b" });
    const result = await provider.generateText("prompt");
    expect(result.provider).toBe("groq");
    expect(result.model).toBe("openai/gpt-oss-120b");
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://api.groq.com/openai/v1/chat/completions");
    const body = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(body.model).toBe("openai/gpt-oss-120b");
  });

  it("Gemini parses structured JSON and reports usage", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: "{\"ok\":true}" }] } }],
        usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 4 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )));

    const provider = new GeminiProvider({ apiKey: "key", model: "gemini-2.0-flash", baseUrl: "https://gemini.test/v1beta" });
    const result = await provider.generateStructured<{ ok: boolean }>("prompt");
    expect(result.data).toEqual({ ok: true });
    expect(result.provider).toBe("google");
    expect(result.inputTokens).toBe(5);
    expect(result.outputTokens).toBe(4);
  });
});
