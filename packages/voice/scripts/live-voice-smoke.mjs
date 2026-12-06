import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ElevenLabsSpeechProvider,
  ElevenLabsTts,
  parseUtterance
} from "../src/index.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const demo = JSON.parse(readFileSync(path.join(root, "data", "demo.json"), "utf8"));
const apiKey = process.env.ELEVENLABS_API_KEY;

if (!apiKey) {
  console.error("ELEVENLABS_API_KEY is missing. Run with: node --env-file=../../.env scripts/live-voice-smoke.mjs");
  process.exit(1);
}

const tts = new ElevenLabsTts({
  apiKey,
  modelId: process.env.ELEVENLABS_MODEL,
  env: process.env
});
const stt = new ElevenLabsSpeechProvider({
  apiKey,
  modelId: process.env.ELEVENLABS_STT_MODEL ?? "scribe_v3",
  languageCode: process.env.ELEVENLABS_STT_LANGUAGE ?? "ar",
  mimeType: "audio/mpeg",
  fileName: "demo.mp3",
  enableLogging: process.env.ELEVENLABS_STT_ENABLE_LOGGING === "true"
});

const result = {
  kind: "synthetic_smoke_not_acceptance",
  runAt: new Date().toISOString(),
  sentence: demo.spokenDarija,
  typedFallback: demo.typedFallback,
  tts: { ok: false, latencyMs: 0, bytes: 0, error: undefined },
  stt: { ok: false, latencyMs: 0, text: undefined, confidence: undefined, error: undefined },
  parsed: undefined,
  expected: demo.expected,
  matches: undefined,
  note: "ElevenLabs TTS audio is not a human benchmark recording and cannot satisfy P4-014 or BR-AI-08."
};

try {
  const ttsStart = performance.now();
  const audio = await tts.synthesize(demo.spokenDarija, { outputFormat: "mp3_44100_128" });
  result.tts = { ok: true, latencyMs: Math.round(performance.now() - ttsStart), bytes: audio.length };
  try {
    const sttStart = performance.now();
    const transcription = await stt.transcribe(audio);
    result.stt = {
      ok: true,
      latencyMs: Math.round(performance.now() - sttStart),
      text: transcription.text,
      confidence: transcription.confidence
    };
    const parsed = parseUtterance(transcription.text);
    result.parsed = parsed;
    result.matches = Object.entries(demo.expected).every(
      ([key, value]) => parsed[key] === value
    );
  } catch (error) {
    result.stt.error = error instanceof Error ? error.message : String(error);
  }
} catch (error) {
  result.tts.error = error instanceof Error ? error.message : String(error);
}

await writeFile(
  path.join(root, "data", "live-smoke.json"),
  `${JSON.stringify(result, null, 2)}\n`,
  "utf8"
);

console.log(JSON.stringify(result, null, 2));
if (!result.tts.ok || !result.stt.ok || result.matches !== true) process.exitCode = 1;
