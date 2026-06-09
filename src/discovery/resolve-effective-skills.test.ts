import test from "node:test";
import assert from "node:assert/strict";

import { resolveEffectiveSkills } from "./resolve-effective-skills.js";

const provisional = [
  { name: "foo", description: "local", location: "/tmp/foo/SKILL.md", source: "bootstrap" },
  { name: "bar", description: "local", location: "/tmp/bar/SKILL.md", source: "bootstrap" },
];

const effective = [
  { name: "bar", description: "pi", location: "/tmp/bar/SKILL.md", source: "pi" },
  { name: "baz", description: "pi", location: "/tmp/baz/SKILL.md", source: "pi" },
];

test("resolveEffectiveSkills prefers Pi-effective entries when available", () => {
  const resolved = resolveEffectiveSkills(provisional, effective);

  assert.deepEqual(resolved.map((item) => item.name), ["bar", "baz"]);
  assert.equal(resolved[0]?.description, "pi");
});

test("resolveEffectiveSkills falls back to provisional entries when Pi-effective is empty", () => {
  const resolved = resolveEffectiveSkills(provisional, []);

  assert.deepEqual(resolved.map((item) => item.name), ["foo", "bar"]);
});
