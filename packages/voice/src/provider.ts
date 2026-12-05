import type { SpeechProvider, Transcription } from "./types.ts";

export class SpeechUnavailableError extends Error {
  constructor(message = "speech provider is unavailable") {
    super(message);
    this.name = "SpeechUnavailableError";
  }
}

export class DisabledSpeechProvider implements SpeechProvider {
  readonly name = "disabled";

  async transcribe(): Promise<Transcription> {
    throw new SpeechUnavailableError("speech is disabled");
  }
}

export class FakeSpeechProvider implements SpeechProvider {
  readonly name: string;
  private readonly scripts: (Transcription | Error)[];

  constructor(name: string, scripts: (Transcription | Error)[]) {
    this.name = name;
    this.scripts = [...scripts];
  }

  async transcribe(): Promise<Transcription> {
    const next = this.scripts.shift();
    if (!next) throw new SpeechUnavailableError("the fake provider has no script");
    if (next instanceof Error) throw next;
    return next;
  }
}

export class SpeechRouter {
  private readonly providers: readonly SpeechProvider[];

  constructor(providers: readonly SpeechProvider[]) {
    this.providers = providers;
  }

  async transcribe(audio: Uint8Array): Promise<Transcription> {
    for (const provider of this.providers) {
      try {
        return await provider.transcribe(audio);
      } catch (error) {
        if (!(error instanceof SpeechUnavailableError)) throw error;
      }
    }
    throw new SpeechUnavailableError("all speech providers failed");
  }
}
