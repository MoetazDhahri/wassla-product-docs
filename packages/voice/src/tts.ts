import {
  getVoicePersona,
  resolveVoiceId,
  type VoicePersona
} from "./voicePersonas.ts";

export class TtsUnavailableError extends Error {
  constructor(message = "text-to-speech is unavailable") {
    super(message);
    this.name = "TtsUnavailableError";
  }
}

export interface ElevenLabsTtsOptions {
  apiKey: string;
  baseUrl?: string;
  modelId?: string;
  defaultPersonaId?: "yasmine" | "adam";
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}

export interface SynthesizeOptions {
  personaId?: "yasmine" | "adam";
  voiceId?: string;
  outputFormat?: string;
}

export class ElevenLabsTts {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly modelId: string;
  private readonly defaultPersonaId: "yasmine" | "adam";
  private readonly fetchImpl: typeof fetch;
  private readonly env: Record<string, string | undefined>;

  constructor(options: ElevenLabsTtsOptions) {
    if (!options.apiKey) throw new Error("ELEVENLABS_API_KEY is required");
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl ?? "https://api.elevenlabs.io").replace(/\/$/, "");
    this.modelId = options.modelId ?? "eleven_flash_v2_5";
    this.defaultPersonaId = options.defaultPersonaId ?? "yasmine";
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.env = options.env ?? process.env;
  }

  persona(id?: "yasmine" | "adam"): VoicePersona {
    return getVoicePersona(id ?? this.defaultPersonaId) ?? getVoicePersona("yasmine")!;
  }

  async synthesize(text: string, options: SynthesizeOptions = {}): Promise<Uint8Array> {
    if (!text.trim()) throw new Error("text is required");
    const persona = this.persona(options.personaId);
    const voiceId = options.voiceId ?? resolveVoiceId(persona, this.env);
    const outputFormat = options.outputFormat ?? "mp3_44100_128";

    try {
      const response = await this.fetchImpl(
        `${this.baseUrl}/v1/text-to-speech/${voiceId}?output_format=${outputFormat}`,
        {
          method: "POST",
          headers: {
            "xi-api-key": this.apiKey,
            "Content-Type": "application/json",
            Accept: "audio/mpeg"
          },
          body: JSON.stringify({
            text,
            model_id: this.modelId,
            voice_settings: {
              stability: 0.45,
              similarity_boost: 0.8,
              style: 0.2,
              use_speaker_boost: true
            }
          })
        }
      );

      if (!response.ok) {
        throw new TtsUnavailableError(`ElevenLabs returned HTTP ${response.status}`);
      }

      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (error instanceof TtsUnavailableError) throw error;
      throw new TtsUnavailableError("ElevenLabs request failed");
    }
  }
}
