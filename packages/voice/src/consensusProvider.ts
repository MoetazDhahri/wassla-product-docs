import { parseUtterance } from "./parser.ts";
import { SpeechUnavailableError } from "./provider.ts";
import type { SpeechProvider, Transcription } from "./types.ts";

export interface ConsensusSpeechOptions {
  providers: readonly SpeechProvider[];
  now?: Date;
  agreementWeight?: number;
}

interface Candidate extends Transcription {
  parseScore: number;
  agreement: number;
  totalScore: number;
}

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter((token) => token.length > 0) ?? []
  );
}

function jaccard(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 && right.size === 0) return 1;
  let intersection = 0;
  for (const token of left) if (right.has(token)) intersection += 1;
  return intersection / (left.size + right.size - intersection);
}

function scoreParse(text: string, now: Date): number {
  const parsed = parseUtterance(text, { now });
  const missingPenalty = parsed.missing.length * 8;
  const intentBonus = parsed.intent === "unknown" ? 0 : 10;
  return parsed.confidence * 100 - missingPenalty + intentBonus;
}

export class ConsensusSpeechProvider implements SpeechProvider {
  readonly name = "consensus";
  private readonly providers: readonly SpeechProvider[];
  private readonly now: () => Date;
  private readonly agreementWeight: number;

  constructor(options: ConsensusSpeechOptions) {
    if (options.providers.length === 0) {
      throw new Error("consensus needs at least one speech provider");
    }
    this.providers = options.providers;
    const fixedNow = options.now;
    this.now = fixedNow ? () => fixedNow : () => new Date();
    this.agreementWeight = options.agreementWeight ?? 15;
  }

  async transcribe(audio: Uint8Array): Promise<Transcription> {
    const settled = await Promise.allSettled(
      this.providers.map((provider) => provider.transcribe(audio))
    );
    const transcriptions = settled
      .filter((result): result is PromiseFulfilledResult<Transcription> => result.status === "fulfilled")
      .map((result) => result.value);

    if (transcriptions.length === 0) {
      throw new SpeechUnavailableError("all consensus speech providers failed");
    }

    const tokenSets = transcriptions.map((item) => tokens(item.text));
    const candidates: Candidate[] = transcriptions.map((item, index) => {
      const otherAgreements = tokenSets
        .map((other, otherIndex) =>
          index === otherIndex ? undefined : jaccard(tokenSets[index]!, other)
        )
        .filter((value): value is number => value !== undefined);
      const agreement =
        otherAgreements.length === 0 ? 0 : Math.max(...otherAgreements);
      const parseScore = scoreParse(item.text, this.now());
      return {
        ...item,
        parseScore,
        agreement,
        totalScore: parseScore + agreement * this.agreementWeight
      };
    });

    candidates.sort((left, right) => right.totalScore - left.totalScore);
    const best = candidates[0]!;
    const confidence = Math.max(
      0,
      Math.min(1, best.confidence * 0.7 + best.agreement * 0.3)
    );

    return {
      text: best.text,
      confidence,
      provider: `consensus:${transcriptions.map((item) => item.provider).join("+")}`
    };
  }
}

export function scoreConsensusText(text: string, now: Date = new Date()): number {
  return scoreParse(text, now);
}
