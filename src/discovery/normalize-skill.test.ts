import test from "node:test";
import assert from "node:assert/strict";

import type { Skill } from "@earendil-works/pi-coding-agent";

import { normalizeSkillDefinition } from "./normalize-skill.js";
import type { RawSkillFrontmatter } from "./parse-frontmatter.js";

function createSkill(overrides: Partial<Skill> = {}): Skill {
  return {
    name: "test-skill",
    description: "Test skill description",
    filePath: "/work/test-skill/SKILL.md",
    baseDir: "/work/test-skill",
    disableModelInvocation: false,
    sourceInfo: {
      path: "/work/test-skill/SKILL.md",
      source: "local",
      scope: "project",
      origin: "top-level",
      baseDir: "/work/test-skill",
    },
    ...overrides,
  };
}

function normalize(frontmatter: RawSkillFrontmatter, skill = createSkill()) {
  return normalizeSkillDefinition(skill, {
    frontmatter,
    body_markdown: "  # Body\nKeep surrounding whitespace.  ",
  });
}

test("normalizeSkillDefinition handles minimal skills and boolean defaults", () => {
  const normalized = normalize({});

  assert.equal(normalized.name, "test-skill");
  assert.equal(normalized.description, "Test skill description");
  assert.equal(normalized.location, "/work/test-skill/SKILL.md");
  assert.equal(normalized.base_dir, "/work/test-skill");
  assert.equal(normalized.source, "local");
  assert.equal(normalized.scope, "project");
  assert.equal(normalized.disable_model_invocation, false);
  assert.equal(normalized.user_invocable, true);
  assert.deepEqual(normalized.arguments, []);
  assert.deepEqual(normalized.allowed_tools, []);
  assert.deepEqual(normalized.disallowed_tools, []);
  assert.deepEqual(normalized.metadata, {});
  assert.equal(normalized.body_markdown, "  # Body\nKeep surrounding whitespace.  ");
});

test("normalizeSkillDefinition maps optional fields and splits list fields", () => {
  const normalized = normalize({
    when_to_use: "Use when testing normalization.",
    "user-invocable": false,
    "argument-hint": "<issue> <branch>",
    arguments: " issue   branch\towner ",
    "allowed-tools": "bash, read  write\nedit",
    "disallowed-tools": [" grep ", "", " find"],
    compatibility: "pi >= 0.74",
    license: "MIT",
  });

  assert.equal(normalized.when_to_use, "Use when testing normalization.");
  assert.equal(normalized.user_invocable, false);
  assert.equal(normalized.argument_hint, "<issue> <branch>");
  assert.deepEqual(normalized.arguments, ["issue", "branch", "owner"]);
  assert.deepEqual(normalized.allowed_tools, ["bash", "read", "write", "edit"]);
  assert.deepEqual(normalized.disallowed_tools, ["grep", "find"]);
  assert.equal(normalized.compatibility, "pi >= 0.74");
  assert.equal(normalized.license, "MIT");
});

test("normalizeSkillDefinition falls back base_dir to the skill file dirname", () => {
  const skill = {
    ...createSkill({ filePath: "/fallback/skill/SKILL.md" }),
    baseDir: undefined,
  } as unknown as Skill;

  const normalized = normalize({}, skill);

  assert.equal(normalized.base_dir, "/fallback/skill");
});

test("normalizeSkillDefinition reads disableModelInvocation from the discovered skill", () => {
  const normalized = normalize({}, createSkill({ disableModelInvocation: true }));

  assert.equal(normalized.disable_model_invocation, true);
});

test("normalizeSkillDefinition coerces metadata to string-only values", () => {
  const frontmatter = {
    metadata: {
      owner: "furbyhaxx",
      count: 3,
      enabled: true,
      empty: "",
      none: null,
      nested: { value: "ignored" },
      list: ["ignored"],
    },
  } as unknown as RawSkillFrontmatter;

  const normalized = normalize(frontmatter);

  assert.deepEqual(normalized.metadata, {
    owner: "furbyhaxx",
    count: "3",
    enabled: "true",
    empty: "",
  });
});
