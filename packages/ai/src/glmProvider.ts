import { ModelRouter, ProviderUnavailableError, type ModelProvider } from "./provider.ts";
import { getTool } from "./toolRegistry.ts";
import type { ModelRequest, ModelResponse, ToolName } from "./types.ts";

export interface GlmProviderOptions {
  apiKey: string;
  baseUrl?: string;
  model?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  temperature?: number;
  maxTokens?: number;
  thinking?: "enabled" | "disabled";
  maxRetries?: number;
  retryBaseMs?: number;
}

interface GlmMessage {
  content?: string | null;
  tool_calls?: readonly {
    id?: string;
    function?: { name?: string; arguments?: string };
  }[];
}

interface GlmResponse {
  choices?: readonly { message?: GlmMessage }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
  };
}

export class GlmProvider implements ModelProvider {
  readonly name: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly temperature: number;
  private readonly maxTokens: number;
  private readonly thinking: "enabled" | "disabled";
  private readonly maxRetries: number;
  private readonly retryBaseMs: number;

  constructor(options: GlmProviderOptions) {
    if (!options.apiKey) throw new Error("GLM_API_KEY is required");
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl ?? "https://api.z.ai/api/paas/v4").replace(/\/$/, "");
    this.model = options.model ?? "glm-4.7-flash";
    this.name = this.model;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.temperature = options.temperature ?? 0.7;
    this.maxTokens = options.maxTokens ?? 1_000;
    this.thinking = options.thinking ?? "disabled";
    this.maxRetries = options.maxRetries ?? 2;
    this.retryBaseMs = options.retryBaseMs ?? 500;
  }

  async complete(request: ModelRequest): Promise<ModelResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    const tools = request.tools.map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: {
          type: "object",
          properties: {},
          additionalProperties: true
        }
      }
    }));

    const body = JSON.stringify({
      model: this.model,
      messages: request.messages.map((message) => ({
        role: message.role,
        content: message.content
      })),
      tools: tools.length > 0 ? tools : undefined,
      tool_choice: tools.length > 0 ? "auto" : undefined,
      thinking: { type: this.thinking },
      temperature: this.temperature,
      max_tokens: this.maxTokens,
      stream: false
    });

    let response: Response | undefined;

    try {
      for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
        response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-Type": "application/json"
          },
          body,
          signal: controller.signal
        });

        if (response.ok) break;

        if (
          (response.status === 429 || response.status === 503) &&
          attempt < this.maxRetries
        ) {
          const retryAfter = Number(response.headers.get("retry-after"));
          const waitMs =
            Number.isFinite(retryAfter) && retryAfter > 0
              ? retryAfter * 1000
              : this.retryBaseMs * 2 ** attempt;
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          continue;
        }

        throw new ProviderUnavailableError(`GLM returned HTTP ${response.status}`);
      }

      if (!response?.ok) throw new ProviderUnavailableError("GLM request failed");

      const data = (await response.json()) as GlmResponse;
      const message = data.choices?.[0]?.message;
      const toolCalls = (message?.tool_calls ?? []).map((call) => {
        const name = call.function?.name ?? "";
        if (!getTool(name)) {
          throw new ProviderUnavailableError(`GLM returned unknown tool ${name}`);
        }
        let args: Record<string, unknown> = {};
        try {
          args = call.function?.arguments
            ? (JSON.parse(call.function.arguments) as Record<string, unknown>)
            : {};
        } catch {
          throw new ProviderUnavailableError("GLM returned invalid tool arguments");
        }
        return { name: name as ToolName, arguments: args };
      });

      return {
        content: message?.content ?? undefined,
        toolCalls,
        usage: {
          inputTokens: data.usage?.prompt_tokens ?? 0,
          outputTokens: data.usage?.completion_tokens ?? 0,
          costEur: 0
        }
      };
    } catch (error) {
      if (error instanceof ProviderUnavailableError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new ProviderUnavailableError("GLM request timed out");
      }
      throw new ProviderUnavailableError("GLM request failed");
    } finally {
      clearTimeout(timer);
    }
  }
}

export interface GlmRouterOptions extends Omit<GlmProviderOptions, "model"> {
  primaryModel?: string;
  fallbackModel?: string;
}

export function createGlmRouter(options: GlmRouterOptions): ModelRouter {
  const primary = new GlmProvider({
    ...options,
    model: options.primaryModel ?? "glm-4.7-flash"
  });
  if (!options.fallbackModel) return new ModelRouter([primary]);
  const fallback = new GlmProvider({
    ...options,
    model: options.fallbackModel
  });
  return new ModelRouter([primary, fallback]);
}
