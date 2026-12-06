import test from "node:test";
import assert from "node:assert/strict";

import { ConsensusSpeechProvider } from "../src/consensusProvider.ts";
import { FakeSpeechProvider, SpeechUnavailableError } from "../src/provider.ts";
import type { Transcription } from "../src/types.ts";

const now = new Date("2026-01-10T10:00:00Z");
const audio = new Uint8Array([1, 2, 3]);

const transcription = (text: string, provider: string): Transcription => ({
  text,
  confidence: 0.9,
  provider
});

test("consensus prefers the transcript that the parser understands best", async () => {
  const provider = new ConsensusSpeechProvider({
    now,
    providers: [
      new FakeSpeechProvider("elevenlabs", [
        transcription("Link 5 litres zit zeytoun 70 euro", "elevenlabs")
      ]),
      new FakeSpeechProvider("tunispeech", [
        transcription(
          "Link 5 litres zit zeytoun 70 euro shipping 10 euro France",
          "tunispeech"
        )
      ])
    ]
  });

  const result = await provider.transcribe(audio);
  assert.match(result.text, /shipping 10 euro France/);
  assert.match(result.provider, /elevenlabs/);
  assert.match(result.provider, /tunispeech/);
});

test("consensus keeps the primary when it is the only usable transcript", async () => {
  const provider = new ConsensusSpeechProvider({
    now,
    providers: [
      new FakeSpeechProvider("elevenlabs", [
        transcription(
          "Link 5 litres zit zeytoun 70 euro shipping 10 euro France",
          "elevenlabs"
        )
      ]),
      new FakeSpeechProvider("tunispeech", [
        transcription("hello there", "tunispeech")
      ])
    ]
  });

  const result = await provider.transcribe(audio);
  assert.match(result.text, /shipping 10 euro France/);
});

test("consensus fails closed when every provider fails", async () => {
  const provider = new ConsensusSpeechProvider({
    now,
    providers: [
      new FakeSpeechProvider("one", [new Error("down")]),
      new FakeSpeechProvider("two", [new Error("down")])
    ]
  });

  await assert.rejects(() => provider.transcribe(audio), SpeechUnavailableError);
});

test("consensus accepts one provider and returns its transcript", async () => {
  const provider = new ConsensusSpeechProvider({
    now,
    providers: [
      new FakeSpeechProvider("only", [
        transcription("record a sale of 150 dinars to Ali", "only")
      ])
    ]
  });

  const result = await provider.transcribe(audio);
  assert.equal(result.text, "record a sale of 150 dinars to Ali");
  assert.equal(result.confidence, 0.63);
});
