export interface AiProviderMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface GenerateTextOptions {
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  /**
   * Provider-specific: disable the model's internal reasoning trace when the
   * provider supports it (LongCat uses `chat_template_kwargs.thinking=false`).
   * When reasoning is enabled the model can consume the whole token budget on
   * `reasoning_content` and return an empty `content`. Leave undefined to keep
   * the provider default.
   */
  thinking?: boolean;
}

export interface GenerateStructuredOptions {
  schema?: unknown;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  thinking?: boolean;
}

export interface AiProviderResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
  provider: string;
}

export interface AiProviderStructuredResult<T> {
  data: T;
  inputTokens: number;
  outputTokens: number;
  model: string;
  provider: string;
}

export interface AiProvider {
  readonly name: string;
  generateText(prompt: string, options?: GenerateTextOptions): Promise<AiProviderResult>;
  generateStructured<T>(prompt: string, options?: GenerateStructuredOptions): Promise<AiProviderStructuredResult<T>>;
}
