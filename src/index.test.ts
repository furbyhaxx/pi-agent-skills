import test from "node:test";
import assert from "node:assert/strict";

import registerPiAgentSkills from "./index.js";
import * as constants from "./constants.js";

test("package entry exports a default extension factory", () => {
  assert.equal(typeof registerPiAgentSkills, "function");
});

test("shared constants expose the reserved skill tool name", () => {
  assert.equal(constants.RESERVED_SKILL_TOOL_NAME, "skill");
});
