import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import {
  PROMPTS,
  PROMPT_STYLE_VERSION,
  PROMPT_VERSION
} from "../src/promptRegistry.ts";

const output = fileURLToPath(new URL("../prompt-freeze.json", import.meta.url));

const freeze = {
  frozenAt: new Date().toISOString(),
  styleVersion: PROMPT_STYLE_VERSION,
  promptVersion: PROMPT_VERSION,
  count: PROMPTS.length,
  prompts: PROMPTS.map((prompt) => ({
    id: prompt.id,
    agent: prompt.agent,
    locale: prompt.locale,
    version: prompt.version,
    styleVersion: prompt.styleVersion,
    hash: prompt.hash
  }))
};

await writeFile(output, `${JSON.stringify(freeze, null, 2)}\n`, "utf8");
console.log(`Froze ${freeze.count} prompts at v${freeze.promptVersion}, style v${freeze.styleVersion}.`);
