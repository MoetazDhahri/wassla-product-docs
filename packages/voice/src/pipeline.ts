import { parseUtterance } from "./parser.ts";
import { SpeechUnavailableError } from "./provider.ts";
import type {
  ParseOptions,
  SpeechProvider,
  VoicePipelineResult,
  VoicePipelineSafeResult
} from "./types.ts";

export class VoicePipeline {
  private readonly provider: SpeechProvider;
  private readonly options: ParseOptions;

  constructor(provider: SpeechProvider, options: ParseOptions = {}) {
    this.provider = provider;
    this.options = options;
  }

  async process(audio: Uint8Array): Promise<VoicePipelineResult> {
    const transcription = await this.provider.transcribe(audio);
    const parsed = parseUtterance(transcription.text, this.options);
    return { transcription, parsed };
  }

  async processSafely(audio: Uint8Array): Promise<VoicePipelineSafeResult> {
    try {
      return { ok: true, result: await this.process(audio) };
    } catch (error) {
      if (error instanceof SpeechUnavailableError) {
        return { ok: false, reason: "unavailable" };
      }
      throw error;
    }
  }
}
