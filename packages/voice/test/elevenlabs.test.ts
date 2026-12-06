import test from "node:test";
import assert from "node:assert/strict";

import { ElevenLabsSpeechProvider } from "../src/elevenLabsProvider.ts";
import { SpeechUnavailableError } from "../src/provider.ts";

test("ElevenLabs speech provider sends a private transcription request", async () => {
  let url = "";
  let init: RequestInit | undefined;
  const provider = new ElevenLabsSpeechProvider({
    apiKey: "test-key",
    languageCode: "ar",
    fetchImpl: (async (input, options) => {
      url = String(input);
      init = options;
      return new Response(
        JSON.stringify({ text: "bict 5 litres zit zeytoun", language_probability: 0.94 }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch
  });

  const result = await provider.transcribe(new Uint8Array([1, 2, 3]));

  assert.equal(result.text, "bict 5 litres zit zeytoun");
  assert.equal(result.confidence, 0.94);
  assert.equal(result.provider, "elevenlabs");
  assert.match(url, /\/v1\/speech-to-text\?enable_logging=false$/);
  assert.equal((init?.headers as Record<string, string>)["xi-api-key"], "test-key");
  assert.ok(init?.body instanceof FormData);
});

test("ElevenLabs speech provider can opt into provider-side logging", async () => {
  let url = "";
  const provider = new ElevenLabsSpeechProvider({
    apiKey: "test-key",
    enableLogging: true,
    fetchImpl: (async (input) => {
      url = String(input);
      return new Response(JSON.stringify({ text: "hello" }), { status: 200 });
    }) as typeof fetch
  });
  await provider.transcribe(new Uint8Array([1]));
  assert.match(url, /enable_logging=true$/);
});

test("ElevenLabs speech provider refuses empty audio without a network call", async () => {
  let called = false;
  const provider = new ElevenLabsSpeechProvider({
    apiKey: "test-key",
    fetchImpl: (async () => {
      called = true;
      return new Response("{}");
    }) as typeof fetch
  });

  await assert.rejects(() => provider.transcribe(new Uint8Array()), SpeechUnavailableError);
  assert.equal(called, false);
});

test("ElevenLabs speech provider fails closed on HTTP and empty text", async () => {
  const httpFailure = new ElevenLabsSpeechProvider({
    apiKey: "test-key",
    fetchImpl: (async () => new Response("no", { status: 500 })) as typeof fetch
  });
  await assert.rejects(
    () => httpFailure.transcribe(new Uint8Array([1])),
    SpeechUnavailableError
  );

  const emptyText = new ElevenLabsSpeechProvider({
    apiKey: "test-key",
    fetchImpl: (async () =>
      new Response(JSON.stringify({ text: "   " }), { status: 200 })) as typeof fetch
  });
  await assert.rejects(
    () => emptyText.transcribe(new Uint8Array([1])),
    SpeechUnavailableError
  );
});
