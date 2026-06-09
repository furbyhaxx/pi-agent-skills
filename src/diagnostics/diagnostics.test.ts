import test from "node:test";
import assert from "node:assert/strict";

import {
  createSkillDiagnostic,
  type SkillDiagnostic,
} from "./diagnostics.js";

test("createSkillDiagnostic builds stable structured diagnostics", () => {
  const diagnostic = createSkillDiagnostic({
    kind: "collision",
    skill_name: "foo",
    message: "duplicate skill",
  });

  assert.equal(diagnostic.kind, "collision");
  assert.equal(diagnostic.skill_name, "foo");
  assert.equal(diagnostic.message, "duplicate skill");
});
