import test from "node:test";
import assert from "node:assert/strict";

import { reconstructSkillsBranchState } from "./reconstruct-state.js";
import type { SkillsBranchState } from "../types.js";

type ReconstructEntry = Parameters<typeof reconstructSkillsBranchState>[0][number];

function makeState(active_order: string[]): SkillsBranchState {
  const active: SkillsBranchState["active"] = {};

  for (const name of active_order) {
    active[name] = {
      name,
      activation_source: "tool",
      parsed_arguments: {},
      render_mode: "pi",
      rendered_content: `# ${name}`,
      skill_tree: ["SKILL.md"],
      tree_truncated: false,
      allowed_tools: [],
      disallowed_tools: [],
      activation_order: 1,
      root: `/tmp/${name}`,
      entry: `/tmp/${name}/SKILL.md`,
    };
  }

  return {
    active,
    active_order,
    effective_tools: active_order.length ? ["skill", "read"] : ["read"],
    baseline_tools: ["read"],
  };
}

function skillResult(branch_state: SkillsBranchState): ReconstructEntry {
  return {
    type: "message",
    message: {
      role: "toolResult",
      toolName: "skill",
      details: { branch_state },
    },
  };
}

test("reconstructSkillsBranchState replays latest skill tool branch state", () => {
  const state = reconstructSkillsBranchState([skillResult(makeState(["foo"]))]);

  assert.deepEqual(state.active_order, ["foo"]);
  assert.equal(state.active.foo?.rendered_content, "# foo");
  assert.deepEqual(state.effective_tools, ["skill", "read"]);
});

test("reconstructSkillsBranchState returns a fresh empty state for empty entries", () => {
  const first = reconstructSkillsBranchState([]);
  const second = reconstructSkillsBranchState([]);

  assert.deepEqual(first.active, {});
  assert.equal(first.active_order.length, 0);
  assert.equal(first.effective_tools.length, 0);
  assert.equal(first.baseline_tools.length, 0);
  assert.notStrictEqual(first, second);
  assert.notStrictEqual(first.active, second.active);
  assert.notStrictEqual(first.active_order, second.active_order);
  assert.notStrictEqual(first.effective_tools, second.effective_tools);
  assert.notStrictEqual(first.baseline_tools, second.baseline_tools);

  first.active_order.push("leaked");
  assert.equal(second.active_order.length, 0);
});

test("reconstructSkillsBranchState skips irrelevant entries", () => {
  const state = reconstructSkillsBranchState([
    { type: "summary" },
    { type: "message", message: { role: "user" } },
    {
      type: "message",
      message: {
        role: "toolResult",
        toolName: "read",
        details: { branch_state: makeState(["ignored"]) },
      },
    },
    skillResult(makeState(["foo"])),
  ]);

  assert.deepEqual(state.active_order, ["foo"]);
  assert.equal(state.active.foo?.rendered_content, "# foo");
  assert.equal(state.active.ignored, undefined);
});

test("reconstructSkillsBranchState takes the latest skill result", () => {
  const state = reconstructSkillsBranchState([
    skillResult(makeState(["foo"])),
    skillResult(makeState(["bar"])),
  ]);

  assert.deepEqual(state.active_order, ["bar"]);
  assert.equal(state.active.bar?.rendered_content, "# bar");
  assert.equal(state.active.foo, undefined);
});
