import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  PROMPTS,
  PROMPT_STYLE_VERSION,
  PROMPT_VERSION
} from "../src/promptRegistry.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const freeze = JSON.parse(
  readFileSync(path.join(root, "prompt-freeze.json"), "utf8")
) as {
  styleVersion: string;
  promptVersion: number;
  count: number;
  prompts: {
    id: string;
    agent: string;
    locale: string;
    version: number;
    styleVersion: string;
    hash: string;
  }[];
};

test("prompt freeze matches the live prompt registry", () => {
  assert.equal(freeze.promptVersion, PROMPT_VERSION);
  assert.equal(freeze.styleVersion, PROMPT_STYLE_VERSION);
  assert.equal(freeze.count, PROMPTS.length);
  assert.equal(freeze.count, 18);

  for (const prompt of PROMPTS) {
    const frozen = freeze.prompts.find((entry) => entry.id === prompt.id);
    assert.ok(frozen, `${prompt.id} is missing from the freeze`);
    assert.equal(frozen.agent, prompt.agent);
    assert.equal(frozen.locale, prompt.locale);
    assert.equal(frozen.version, prompt.version);
    assert.equal(frozen.styleVersion, prompt.styleVersion);
    assert.equal(frozen.hash, prompt.hash);
    assert.equal(frozen.hash.length, 64);
  }
});

test("prompt freeze has no duplicate IDs and only v2 prompts", () => {
  assert.equal(new Set(freeze.prompts.map((prompt) => prompt.id)).size, 18);
  assert.ok(freeze.prompts.every((prompt) => prompt.version === 2));
  assert.ok(freeze.prompts.every((prompt) => prompt.styleVersion === "2"));
});
