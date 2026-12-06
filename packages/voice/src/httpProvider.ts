import { SpeechUnavailableError } from "./provider.ts";
import type { SpeechProvider, Transcription } from "./types.ts";

export interface HttpSpeechOptions {
  endpoint: string;
  name?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

interface HttpSpeechResponse {
  text?: string;
  confidence?: number;
  provider?: string;
}

export class HttpSpeechProvider implements SpeechProvider {
  readonly name: string;
  private readonly endpoint: string;
  private readonly headers: Record<string, string>;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: HttpSpeechOptions) {
    if (!options.endpoint) throw new Error("speech endpoint is required");
    this.endpoint = options.endpoint;
    this.name = options.name ?? "http";
    this.headers = options.headers ?? {};
    this.timeoutMs = options.timeoutMs ?? 120_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async transcribe(audio: Uint8Array): Promise<Transcription> {
    if (audio.length === 0) throw new SpeechUnavailableError("audio is empty");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const bytes = new Uint8Array(audio);

    try {
      const response = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers: {
          ...this.headers,
          "Content-Type": "audio/wav"
        },
        body: new Blob([bytes.buffer as ArrayBuffer], { type: "audio/wav" }),
        signal: controller.signal
      });

      if (!response.ok) {
        throw new SpeechUnavailableError(`speech endpoint returned HTTP ${response.status}`);
      }

      const data = (await response.json()) as HttpSpeechResponse;
      if (!data.text?.trim()) {
        throw new SpeechUnavailableError("speech endpoint returned no text");
      }

      return {
        text: data.text,
        confidence: data.confidence ?? 0.9,
        provider: data.provider ?? this.name
      };
    } catch (error) {
      if (error instanceof SpeechUnavailableError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new SpeechUnavailableError("speech endpoint timed out");
      }
      throw new SpeechUnavailableError("speech endpoint failed");
    } finally {
      clearTimeout(timer);
    }
  }
}
