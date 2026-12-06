import test from "node:test";
import assert from "node:assert/strict";

import { AzureSpeechProvider } from "../src/azureProvider.ts";
import { SpeechUnavailableError } from "../src/provider.ts";

test("Azure Speech sends WAV audio for ar-TN and returns the transcript", async () => {
  let url = "";
  const provider = new AzureSpeechProvider({
    apiKey: "test-key",
    region: "francecentral",
    fetchImpl: (async (input) => {
      url = String(input);
      return new Response(
        JSON.stringify({
          RecognitionStatus: "Success",
          DisplayText: "بيك 5 لتر زيت زيتون",
          NBest: [{ Display: "بيك 5 لتر زيت زيتون", Confidence: 0.91 }]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch
  });

  const result = await provider.transcribe(new Uint8Array([1, 2, 3]));

  assert.equal(result.text, "بيك 5 لتر زيت زيتون");
  assert.equal(result.confidence, 0.91);
  assert.equal(result.provider, "azure");
  assert.match(url, /language=ar-TN/);
  assert.match(url, /francecentral\.stt\.speech\.microsoft\.com/);
});

test("Azure Speech fails closed on no match and HTTP errors", async () => {
  const noMatch = new AzureSpeechProvider({
    apiKey: "test-key",
    region: "francecentral",
    fetchImpl: (async () =>
      new Response(JSON.stringify({ RecognitionStatus: "NoMatch" }), {
        status: 200
      })) as typeof fetch
  });
  await assert.rejects(
    () => noMatch.transcribe(new Uint8Array([1])),
    SpeechUnavailableError
  );

  const httpFailure = new AzureSpeechProvider({
    apiKey: "test-key",
    region: "francecentral",
    fetchImpl: (async () => new Response("no", { status: 401 })) as typeof fetch
  });
  await assert.rejects(
    () => httpFailure.transcribe(new Uint8Array([1])),
    SpeechUnavailableError
  );
});
