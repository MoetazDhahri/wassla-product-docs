export type VoiceGender = "female" | "male";

export interface VoicePersona {
  id: "yasmine" | "adam";
  name: string;
  gender: VoiceGender;
  envKey: "ELEVENLABS_VOICE_ID_FEMALE" | "ELEVENLABS_VOICE_ID_MALE";
  fallbackVoiceId: string;
  description: string;
}

export const VOICE_PERSONAS: readonly VoicePersona[] = [
  {
    id: "yasmine",
    name: "Yasmine",
    gender: "female",
    envKey: "ELEVENLABS_VOICE_ID_FEMALE",
    fallbackVoiceId: "EXAVITQu4vr4xnSDxMaL",
    description:
      "Warm female voice; default when no preference is set. Uses a free-plan premade voice because Voice Library voices are blocked on the Free API."
  },
  {
    id: "adam",
    name: "Adam",
    gender: "male",
    envKey: "ELEVENLABS_VOICE_ID_MALE",
    fallbackVoiceId: "pNInz6obpgDQGcFmaJgB",
    description: "Calm male voice; the opposite of Yasmine."
  }
] as const;

export function getVoicePersona(id: string): VoicePersona | undefined {
  return VOICE_PERSONAS.find((persona) => persona.id === id);
}

export function oppositePersona(id: string): VoicePersona {
  const persona = getVoicePersona(id) ?? VOICE_PERSONAS[0];
  return persona.gender === "female" ? VOICE_PERSONAS[1] : VOICE_PERSONAS[0];
}

export function resolveVoiceId(
  persona: VoicePersona,
  env: Record<string, string | undefined> = process.env
): string {
  return env[persona.envKey] ?? persona.fallbackVoiceId;
}
