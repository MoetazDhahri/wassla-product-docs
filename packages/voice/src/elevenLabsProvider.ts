import { SpeechUnavailableError } from "./provider.ts";
import type { SpeechProvider, Transcription } from "./types.ts";

export interface ElevenLabsSpeechOptions {
  apiKey: string;
  baseUrl?: string;
  modelId?: string;
  languageCode?: string;
  mimeType?: string;
  fileName?: string;
  enableLogging?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

interface ElevenLabsTranscript {
  text?: string;
  language_probability?: number;
}

export class ElevenLabsSpeechProvider implements SpeechProvider {
  readonly name = "elevenlabs";
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly modelId: string;
  private readonly languageCode?: string;
  private readonly mimeType: string;
  private readonly fileName: string;
  private readonly enableLogging: boolean;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: ElevenLabsSpeechOptions) {
    if (!options.apiKey) throw new Error("ELEVENLABS_API_KEY is required");
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl ?? "https://api.elevenlabs.io").replace(/\/$/, "");
    this.modelId = options.modelId ?? "scribe_v3";
    this.languageCode = options.languageCode;
    this.mimeType = options.mimeType ?? "audio/wav";
    this.fileName = options.fileName ?? "audio.wav";
    this.enableLogging = options.enableLogging ?? false;
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async transcribe(audio: Uint8Array): Promise<Transcription> {
    if (audio.length === 0) throw new SpeechUnavailableError("audio is empty");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const form = new FormData();
    const bytes = new Uint8Array(audio);
    form.append(
      "file",
      new Blob([bytes.buffer as ArrayBuffer], { type: this.mimeType }),
      this.fileName
    );
    form.append("model_id", this.modelId);
    form.append("tag_audio_events", "false");
    form.append("diarize", "false");
    if (this.languageCode) form.append("language_code", this.languageCode);

    try {
      const response = await this.fetchImpl(
        `${this.baseUrl}/v1/speech-to-text?enable_logging=${this.enableLogging}`,
        {
          method: "POST",
          headers: {
            "xi-api-key": this.apiKey,
            Accept: "application/json"
          },
          body: form,
          signal: controller.signal
        }
      );

      if (!response.ok) {
        throw new SpeechUnavailableError(`ElevenLabs returned HTTP ${response.status}`);
      }

      const data = (await response.json()) as ElevenLabsTranscript;
      if (!data.text?.trim()) throw new SpeechUnavailableError("ElevenLabs returned no text");

      return {
        text: data.text,
        confidence: data.language_probability ?? 0.9,
        provider: this.name
      };
    } catch (error) {
      if (error instanceof SpeechUnavailableError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new SpeechUnavailableError("ElevenLabs request timed out");
      }
      throw new SpeechUnavailableError("ElevenLabs request failed");
    } finally {
      clearTimeout(timer);
    }
  }
}
