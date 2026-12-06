import test from "node:test";
import assert from "node:assert/strict";

import { HttpSpeechProvider } from "../src/httpProvider.ts";
import { SpeechUnavailableError } from "../src/provider.ts";

test("the HTTP speech provider sends raw WAV and reads the transcript", async () => {
  let contentType = "";
  let body: unknown;
  const provider = new HttpSpeechProvider({
    endpoint: "http://127.0.0.1:8765/transcribe",
    name: "tunispeech-local",
    fetchImpl: (async (_input, init) => {
      contentType = (init?.headers as Record<string, string>)["Content-Type"] ?? "";
      body = init?.body;
      return new Response(JSON.stringify({ text: "اسمي مهدي", confidence: 0.88 }), {
        status: 200
      });
    }) as typeof fetch
  });

  const result = await provider.transcribe(new Uint8Array([1, 2]));

  assert.equal(result.text, "اسمي مهدي");
  assert.equal(result.confidence, 0.88);
  assert.equal(result.provider, "tunispeech-local");
  assert.equal(contentType, "audio/wav");
  assert.ok(body instanceof Blob);
});

test("the HTTP speech provider fails closed on HTTP and empty text", async () => {
  const httpFailure = new HttpSpeechProvider({
    endpoint: "http://127.0.0.1:8765/transcribe",
    fetchImpl: (async () => new Response("no", { status: 500 })) as typeof fetch
  });
  await assert.rejects(
    () => httpFailure.transcribe(new Uint8Array([1])),
    SpeechUnavailableError
  );

  const emptyText = new HttpSpeechProvider({
    endpoint: "http://127.0.0.1:8765/transcribe",
    fetchImpl: (async () =>
      new Response(JSON.stringify({ text: " " }), { status: 200 })) as typeof fetch
  });
  await assert.rejects(
    () => emptyText.transcribe(new Uint8Array([1])),
    SpeechUnavailableError
  );
});
