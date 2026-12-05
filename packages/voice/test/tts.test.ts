import test from "node:test";
import assert from "node:assert/strict";

import {
  ElevenLabsTts,
  getVoicePersona,
  oppositePersona,
  resolveVoiceId,
  TtsUnavailableError,
  VOICE_PERSONAS
} from "../src/index.ts";

test("voice personas are Yasmine female and Adam male", () => {
  assert.equal(VOICE_PERSONAS.length, 2);
  assert.equal(getVoicePersona("yasmine")?.name, "Yasmine");
  assert.equal(getVoicePersona("yasmine")?.gender, "female");
  assert.equal(getVoicePersona("adam")?.name, "Adam");
  assert.equal(getVoicePersona("adam")?.gender, "male");
  assert.equal(oppositePersona("yasmine").name, "Adam");
  assert.equal(oppositePersona("adam").name, "Yasmine");
});

test("voice id resolves from env with a fallback", () => {
  const persona = getVoicePersona("yasmine")!;
  assert.equal(resolveVoiceId(persona, {}), persona.fallbackVoiceId);
  assert.equal(resolveVoiceId(persona, { ELEVENLABS_VOICE_ID_FEMALE: "voice-123" }), "voice-123");
});

test("ElevenLabs TTS sends the right request and returns bytes", async () => {
  let url = "";
  let headers: Record<string, string> = {};
  let body: Record<string, unknown> = {};

  const fetchImpl = async (
    input: string | URL | Request,
    init?: RequestInit
  ): Promise<Response> => {
    url = String(input);
    headers = (init?.headers ?? {}) as Record<string, string>;
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
  };

  const tts = new ElevenLabsTts({
    apiKey: "test-key",
    fetchImpl,
    env: { ELEVENLABS_VOICE_ID_FEMALE: "female-voice" }
  });
  const audio = await tts.synthesize("Hello from Wassla", { personaId: "yasmine" });

  assert.deepEqual([...audio], [1, 2, 3]);
  assert.match(url, /female-voice/);
  assert.match(url, /mp3_44100_128/);
  assert.equal(headers["xi-api-key"], "test-key");
  assert.equal(body.model_id, "eleven_flash_v2_5");
  assert.equal(body.text, "Hello from Wassla");
  assert.ok(body.voice_settings);
});

test("ElevenLabs TTS can switch to the opposite voice persona", async () => {
  let url = "";
  const fetchImpl = async (input: string | URL | Request): Promise<Response> => {
    url = String(input);
    return new Response(new Uint8Array([9]), { status: 200 });
  };
  const tts = new ElevenLabsTts({
    apiKey: "test-key",
    fetchImpl,
    env: { ELEVENLABS_VOICE_ID_MALE: "male-voice" }
  });
  await tts.synthesize("Hello", { personaId: "adam" });
  assert.match(url, /male-voice/);
});

test("ElevenLabs TTS fails closed on HTTP errors and empty text", async () => {
  const failing = new ElevenLabsTts({
    apiKey: "test-key",
    fetchImpl: async () => new Response("nope", { status: 500 })
  });
  await assert.rejects(() => failing.synthesize("Hello"), TtsUnavailableError);
  await assert.rejects(() => failing.synthesize("   "), /text is required/);
});

test("ElevenLabs TTS requires a key", () => {
  assert.throws(() => new ElevenLabsTts({ apiKey: "" }));
});
