import test from "node:test";
import assert from "node:assert/strict";

import { reconstructSkillsBranchState } from "./reconstruct-state.js";

const entries = [
  {
    type: "message",
    message: {
      role: "toolResult",
      toolName: "skill",
      details: {
        branch_state: {
          active: {
            foo: {
              name: "foo",
              activation_source: "tool",
              parsed_arguments: {},
              render_mode: "pi",
              rendered_content: "# Foo",
              skill_tree: ["SKILL.md"],
              tree_truncated: false,
              allowed_tools: [],
              disallowed_tools: [],
              activation_order: 1,
              root: "/tmp/foo",
              entry: "/tmp/foo/SKILL.md",
            },
          },
          active_order: ["foo"],
          effective_tools: ["skill", "read"],
          baseline_tools: ["read"],
        },
      },
    },
  },
];

test("reconstructSkillsBranchState replays latest skill tool branch state", () => {
  const state = reconstructSkillsBranchState(entries as never);
  assert.deepEqual(state.active_order, ["foo"]);
  assert.equal(state.active.foo?.rendered_content, "# Foo");
  assert.deepEqual(state.effective_tools, ["skill", "read"]);
});
