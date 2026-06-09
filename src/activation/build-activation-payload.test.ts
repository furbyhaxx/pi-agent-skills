import test from "node:test";
import assert from "node:assert/strict";

import { buildActivationPayload } from "./build-activation-payload.js";

const payload = buildActivationPayload({
  name: "demo",
  root: "/tmp/demo",
  entry: "/tmp/demo/SKILL.md",
  tree: ["SKILL.md", "references/guide.md"],
  tree_truncated: false,
});

test("buildActivationPayload creates model-visible JSON text", () => {
  const parsed = JSON.parse(payload.content_text);
  assert.equal(parsed.skill, "demo");
  assert.equal(parsed.root, "/tmp/demo");
  assert.deepEqual(parsed.tree, ["SKILL.md", "references/guide.md"]);
});
