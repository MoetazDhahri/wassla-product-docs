import { SpeechUnavailableError } from "./provider.ts";
import type { SpeechProvider, Transcription } from "./types.ts";

export interface AzureSpeechOptions {
  apiKey: string;
  region: string;
  language?: string;
  endpoint?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

interface AzureSpeechResponse {
  RecognitionStatus?: string;
  DisplayText?: string;
  Duration?: number;
  NBest?: readonly {
    Display?: string;
    Confidence?: number;
  }[];
}

export class AzureSpeechProvider implements SpeechProvider {
  readonly name = "azure";
  private readonly apiKey: string;
  private readonly region: string;
  private readonly language: string;
  private readonly endpoint?: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: AzureSpeechOptions) {
    if (!options.apiKey) throw new Error("AZURE_SPEECH_KEY is required");
    if (!options.region) throw new Error("AZURE_SPEECH_REGION is required");
    this.apiKey = options.apiKey;
    this.region = options.region;
    this.language = options.language ?? "ar-TN";
    this.endpoint = options.endpoint?.replace(/\/$/, "");
    this.timeoutMs = options.timeoutMs ?? 20_000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async transcribe(audio: Uint8Array): Promise<Transcription> {
    if (audio.length === 0) throw new SpeechUnavailableError("audio is empty");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const base =
      this.endpoint ??
      `https://${this.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1`;
    const url = `${base}?language=${encodeURIComponent(this.language)}&format=detailed`;

    try {
      const response = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": this.apiKey,
          "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
          Accept: "application/json"
        },
        body: audio,
        signal: controller.signal
      });

      if (!response.ok) {
        throw new SpeechUnavailableError(`Azure Speech returned HTTP ${response.status}`);
      }

      const data = (await response.json()) as AzureSpeechResponse;
      const text = data.DisplayText ?? data.NBest?.[0]?.Display;
      if (data.RecognitionStatus !== "Success" || !text?.trim()) {
        throw new SpeechUnavailableError(
          `Azure Speech did not recognise speech (${data.RecognitionStatus ?? "unknown"})`
        );
      }

      return {
        text,
        confidence: data.NBest?.[0]?.Confidence ?? 0.9,
        provider: this.name
      };
    } catch (error) {
      if (error instanceof SpeechUnavailableError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new SpeechUnavailableError("Azure Speech request timed out");
      }
      throw new SpeechUnavailableError("Azure Speech request failed");
    } finally {
      clearTimeout(timer);
    }
  }
}
