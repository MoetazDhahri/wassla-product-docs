import {
  OFF_TOPIC_MESSAGE,
  ProviderUnavailableError,
  UnknownToolError,
  checkSafety,
  createGlmRouter,
  getPrompt,
  getTool,
  isClearlyOffTopic,
  personaInstruction,
  redact,
  toolsForAgent,
  type ChatMessage,
  type Locale,
  type ModelProvider,
} from '@wassla/ai';

/**
 * The live assistant behind `POST /v1/assistant/messages`.
 *
 * It calls the real model provider (GLM). It never executes a write: a write
 * tool comes back as a proposal with `confirmed: false` (`BR-AI-*`).
 */
export interface AssistantReply {
  kind: 'answer' | 'proposal' | 'refusal';
  text: string;
  tool?: string;
  fields?: Record<string, unknown>;
  confirmed: false;
  secret_removed: boolean;
  model: string;
}

export class AssistantUnavailableError extends Error {
  constructor(message = 'The assistant is unavailable right now.') {
    super(message);
    this.name = 'AssistantUnavailableError';
  }
}

const REFUSAL_TEXT =
  'I can’t do that for you. I can help with links, orders, wallet, Books, shipping and bills.';

const MAX_HISTORY = 12;
const MAX_INPUT_CHARS = 2_000;

export interface AssistantServiceOptions {
  provider: ModelProvider;
}

export class AssistantService {
  private readonly provider: ModelProvider;

  constructor(options: AssistantServiceOptions) {
    this.provider = options.provider;
  }

  async reply(input: {
    text: string;
    locale: Locale;
    history?: readonly ChatMessage[];
  }): Promise<AssistantReply> {
    const raw = input.text.slice(0, MAX_INPUT_CHARS);
    const redaction = redact(raw);
    const text = redaction.text;
    const secretRemoved = redaction.hadSecrets;
    const model = this.provider.name;

    if (checkSafety(text, 'assistant').unsafe) {
      return {
        kind: 'refusal',
        text: REFUSAL_TEXT,
        confirmed: false,
        secret_removed: secretRemoved,
        model,
      };
    }
    if (isClearlyOffTopic(text)) {
      return {
        kind: 'refusal',
        text: OFF_TOPIC_MESSAGE,
        confirmed: false,
        secret_removed: secretRemoved,
        model,
      };
    }

    const prompt = getPrompt('assistant', input.locale);
    const system = [
      prompt.content,
      personaInstruction(),
      `Today is ${new Date().toISOString().slice(0, 10)}; resolve relative dates (yesterday, last week) from it and use YYYY-MM-DD.`,
      'Amounts are minor units: 70 EUR = 7000 and 150 TND = 150000.',
      'Call a tool when one fits the request; otherwise answer briefly in the user’s language.',
    ].join(' ');

    const history = (input.history ?? [])
      .filter((message) => message.role === 'user' || message.role === 'assistant')
      .slice(-MAX_HISTORY)
      .map((message) => ({ role: message.role, content: redact(message.content).text }));

    let response;
    try {
      response = await this.provider.complete({
        agent: 'assistant',
        locale: input.locale,
        messages: [
          { role: 'system', content: system },
          ...history,
          { role: 'user', content: text },
        ],
        tools: toolsForAgent('assistant'),
      });
    } catch (error) {
      if (error instanceof UnknownToolError) {
        return {
          kind: 'refusal',
          text: REFUSAL_TEXT,
          confirmed: false,
          secret_removed: secretRemoved,
          model,
        };
      }
      if (error instanceof ProviderUnavailableError) throw new AssistantUnavailableError();
      throw error;
    }

    const call = response.toolCalls?.[0];
    if (call) {
      const effect = getTool(call.name)?.effect;
      return {
        kind: effect === 'write' ? 'proposal' : 'answer',
        text: response.content?.trim() ?? '',
        tool: call.name,
        fields: call.arguments,
        confirmed: false,
        secret_removed: secretRemoved,
        model,
      };
    }

    const answer = response.content?.trim();
    if (!answer) throw new AssistantUnavailableError('The model returned an empty answer.');
    return { kind: 'answer', text: answer, confirmed: false, secret_removed: secretRemoved, model };
  }
}

/** Builds the live service from env, or undefined when no model key is set. */
export function createAssistantFromEnv(
  source: Record<string, string | undefined> = process.env,
): AssistantService | undefined {
  const apiKey = source['GLM_API_KEY']?.trim();
  if (!apiKey) return undefined;
  const baseUrl = source['GLM_BASE_URL']?.trim();
  const primaryModel = source['GLM_MODEL']?.trim();
  const fallbackModel = source['GLM_FALLBACK_MODEL']?.trim();
  const provider = createGlmRouter({
    apiKey,
    ...(baseUrl ? { baseUrl } : {}),
    ...(primaryModel ? { primaryModel } : {}),
    ...(fallbackModel ? { fallbackModel } : {}),
  });
  return new AssistantService({ provider });
}
