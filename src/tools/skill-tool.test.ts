import test from "node:test";
import assert from "node:assert/strict";

import { Type } from "typebox";
import { buildSkillToolDefinition } from "./skill-tool.js";

test("buildSkillToolDefinition exposes activate/deactivate schema", () => {
  const tool = buildSkillToolDefinition({
    activate: async () => ({ content_text: "{}", details: {} }),
    deactivate: async () => ({ content_text: "{}", details: {} }),
  });

  assert.equal(tool.name, "skill");
  assert.equal(tool.label, "Skill");
  assert.equal(tool.parameters.type, "object");
  assert.equal(
    (tool.parameters as unknown as ReturnType<typeof Type.Object> & { properties: { action: { type: string } } })
      .properties.action.type,
    "string",
  );
});
