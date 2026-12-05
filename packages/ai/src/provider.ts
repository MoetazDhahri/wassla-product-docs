import type { ModelRequest, ModelResponse, ModelResult } from "./types.ts";

export class ProviderUnavailableError extends Error {
  constructor(message = "model provider is unavailable") {
    super(message);
    this.name = "ProviderUnavailableError";
  }
}

export interface ModelProvider {
  readonly name: string;
  complete(request: ModelRequest): Promise<ModelResponse>;
}

export class DisabledProvider implements ModelProvider {
  readonly name = "disabled";

  async complete(): Promise<ModelResponse> {
    throw new ProviderUnavailableError("the kill switch is on");
  }
}

export class FakeProvider implements ModelProvider {
  readonly name: string;
  private readonly responses: (ModelResponse | Error)[];

  constructor(name: string, responses: (ModelResponse | Error)[]) {
    this.name = name;
    this.responses = [...responses];
  }

  async complete(): Promise<ModelResponse> {
    const next = this.responses.shift();
    if (!next) throw new ProviderUnavailableError("the fake provider has no response");
    if (next instanceof Error) throw next;
    return next;
  }
}

export class ModelRouter {
  private readonly providers: readonly ModelProvider[];

  constructor(providers: readonly ModelProvider[]) {
    this.providers = providers;
  }

  async completeSafely(request: ModelRequest): Promise<ModelResult> {
    for (const provider of this.providers) {
      try {
        return { ok: true, response: await provider.complete(request) };
      } catch (error) {
        if (!(error instanceof ProviderUnavailableError)) {
          return { ok: false, reason: "invalid" };
        }
      }
    }
    return { ok: false, reason: "unavailable" };
  }
}
