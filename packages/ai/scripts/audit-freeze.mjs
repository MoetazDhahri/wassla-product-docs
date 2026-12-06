import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { PROMPTS, PROMPT_STYLE_VERSION, PROMPT_VERSION } from "../src/promptRegistry.ts";

const freezePath = fileURLToPath(new URL("../prompt-freeze.json", import.meta.url));
const freeze = JSON.parse(readFileSync(freezePath, "utf8"));

const errors = [];
if (freeze.promptVersion !== PROMPT_VERSION) errors.push("prompt version differs");
if (freeze.styleVersion !== PROMPT_STYLE_VERSION) errors.push("style version differs");
if (freeze.count !== PROMPTS.length) errors.push("prompt count differs");

for (const prompt of PROMPTS) {
  const frozen = freeze.prompts.find((entry) => entry.id === prompt.id);
  if (!frozen) errors.push(`${prompt.id} is not frozen`);
  else if (frozen.hash !== prompt.hash) errors.push(`${prompt.id} hash differs`);
}

if (errors.length > 0) {
  console.error(JSON.stringify({ event: "ai.prompt_freeze.failed", errors }, null, 2));
  process.exit(1);
}

console.log(
  JSON.stringify(
    {
      event: "ai.prompt_freeze.verified",
      frozenAt: freeze.frozenAt,
      model: process.env.GLM_MODEL ?? "glm-4.7-flash",
      fallbackModel: process.env.GLM_FALLBACK_MODEL ?? "glm-4.5-flash",
      promptVersion: freeze.promptVersion,
      styleVersion: freeze.styleVersion,
      count: freeze.count
    },
    null,
    2
  )
);
