import test from "node:test";
import assert from "node:assert/strict";

import { SkillRegistry } from "./skill-registry.js";

const BASE = {
  description: "d",
  location: "/tmp/foo/SKILL.md",
  base_dir: "/tmp/foo",
  source: "local",
  scope: "project",
  disable_model_invocation: false,
  user_invocable: true,
  arguments: [],
  allowed_tools: [],
  disallowed_tools: [],
  metadata: {},
  body_markdown: "# Foo"
};

test("SkillRegistry stores and retrieves definitions by name", () => {
  const registry = new SkillRegistry();
  registry.replaceAll([
    { name: "foo", ...BASE },
    { name: "bar", ...BASE, location: "/tmp/bar/SKILL.md", base_dir: "/tmp/bar", body_markdown: "# Bar" }
  ] as never);

  assert.equal(registry.get("foo")?.name, "foo");
  assert.equal(registry.list().length, 2);
});
