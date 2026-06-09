import test from "node:test";
import assert from "node:assert/strict";

import { computeEffectiveTools } from "./tool-overlay.js";

test("computeEffectiveTools applies allowed/disallowed overlays and preserves skill", () => {
  const effective = computeEffectiveTools({
    baseline_tools: ["read", "edit"],
    active_instances: [
      {
        allowed_tools: ["bash"],
        disallowed_tools: ["edit", "skill"]
      }
    ]
  });

  assert.deepEqual(effective.sort(), ["bash", "read", "skill"].sort());
});
