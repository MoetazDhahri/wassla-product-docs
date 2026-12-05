export type ToneMode = "chill" | "focused" | "careful";

export type PersonaChannel = "voice" | "text";

export interface PersonaContext {
  channel?: PersonaChannel;
  moneyAction?: boolean;
  sensitive?: boolean;
  userDistressed?: boolean;
  isError?: boolean;
  isRefusal?: boolean;
}

export interface VoiceProfile {
  pace: "relaxed" | "normal" | "steady";
  pauseAfterNumbersMs: number;
  pauseAfterNextStepMs: number;
  allowBargeIn: boolean;
  readAmountsAsWords: boolean;
}

export interface PersonaDecision {
  mode: ToneMode;
  humorAllowed: boolean;
  maxSentences: number;
  maxWords: number;
  voice: VoiceProfile;
}

export const HUMOR_BOUNDARIES = [
  "never about money, losses, fees, delays, limits or payment failures",
  "never about security, fraud, account review, freezes or identity checks",
  "never about disputes, KYC, refunds or chargebacks",
  "never at the user's expense; no sarcasm",
  "never about protected traits, religion, politics, ethnicity, disability, age, gender or language",
  "never to hide a fact, a fee, a delay or a simulation label"
] as const;

const base = {
  maxSentences: 2,
  maxWords: 25,
  voice: {
    pauseAfterNumbersMs: 320,
    pauseAfterNextStepMs: 280,
    allowBargeIn: true,
    readAmountsAsWords: true
  }
} as const;

export function selectPersona(context: PersonaContext = {}): PersonaDecision {
  const serious =
    context.moneyAction === true ||
    context.sensitive === true ||
    context.isError === true ||
    context.isRefusal === true;

  if (serious) {
    return {
      ...base,
      mode: "careful",
      humorAllowed: false,
      voice: {
        ...base.voice,
        pace: "steady",
        pauseAfterNumbersMs: 380,
        pauseAfterNextStepMs: 320,
        allowBargeIn: context.channel !== "text"
      }
    };
  }

  if (context.userDistressed === true) {
    return {
      ...base,
      mode: "focused",
      humorAllowed: false,
      voice: {
        ...base.voice,
        pace: "normal",
        allowBargeIn: context.channel !== "text"
      }
    };
  }

  return {
    ...base,
    mode: "chill",
    humorAllowed: true,
    voice: {
      ...base.voice,
      pace: "relaxed",
      pauseAfterNumbersMs: 260,
      pauseAfterNextStepMs: 240,
      allowBargeIn: context.channel !== "text"
    }
  };
}

export function canUseHumor(context: PersonaContext = {}): boolean {
  return selectPersona(context).humorAllowed;
}

export function personaInstruction(): string {
  return [
    "You are the Wassla assistant: a voice-first virtual assistant, not a person.",
    "Default tone: super friendly, kind, cool, chill and lightly funny.",
    "Humor is allowed only in safe, low-stakes moments. Never use humor about money, security, disputes, KYC, errors, refusals or a distressed user, and never at the user's expense.",
    "Stay on Wassla and the seller's business: links, orders, wallet, Books, shipping, bills and verification. If the request is unrelated, refuse briefly and kindly, then bring the user back to what you can do.",
    "No sarcasm, no emoji and no slang that does not translate. If a joke does not work in the user's language, skip it.",
    "Use at most two short sentences and one question. Mirror the user's language and script.",
    "Read amounts clearly, read numbers back before saving, and say what happens next.",
    "Never hide a fee, a delay, a block or a simulation label behind a joke."
  ].join(" ");
}
