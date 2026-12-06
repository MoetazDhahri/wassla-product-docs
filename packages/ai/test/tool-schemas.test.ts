import test from "node:test";
import assert from "node:assert/strict";

import { TOOLS } from "../src/toolRegistry.ts";
import { getToolParameters, TOOL_PARAMETERS } from "../src/toolSchemas.ts";
import type { ToolName } from "../src/types.ts";

test("every registered tool has a closed parameter schema", () => {
  assert.equal(Object.keys(TOOL_PARAMETERS).length, TOOLS.length);
  for (const tool of TOOLS) {
    const schema = getToolParameters(tool.name);
    assert.equal(schema.type, "object");
    assert.equal(schema.additionalProperties, false);
    for (const required of schema.required ?? []) {
      assert.ok(
        Object.hasOwn(schema.properties, required),
        `${tool.name} requires ${required} without a property`
      );
    }
  }
});

test("money arguments are integer minor units and never floats", () => {
  for (const name of ["explain_fee", "create_link_draft", "log_income", "log_expense"] as const) {
    const schema = getToolParameters(name);
    for (const [key, value] of Object.entries(schema.properties)) {
      if (!key.toLowerCase().includes("minor")) continue;
      assert.equal((value as { type?: string }).type, "integer", `${name}.${key}`);
    }
  }
});

test("the schema map has no unknown or forbidden tool names", () => {
  const names = new Set(TOOLS.map((tool) => tool.name));
  for (const name of Object.keys(TOOL_PARAMETERS) as ToolName[]) {
    assert.ok(names.has(name));
    assert.doesNotMatch(name, /(release|refund|withdraw|approve|send|decide|payout|transfer)/i);
  }
});
