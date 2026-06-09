import test from "node:test";
import assert from "node:assert/strict";

import { parseSkillMarkdown } from "./parse-frontmatter.js";

const SAMPLE = `---
name: test-skill
description: Test description
user-invocable: false
argument-hint: <issue>
arguments: issue branch
allowed-tools: bash read
when_to_use: Use for tests
disallowed-tools:
  - write
metadata:
  owner: furbyhaxx
---
# Body
Hello $ARGUMENTS
`;

test("parseSkillMarkdown extracts supported compatibility frontmatter", () => {
  const parsed = parseSkillMarkdown(SAMPLE);

  assert.equal(parsed.frontmatter.name, "test-skill");
  assert.equal(parsed.frontmatter.description, "Test description");
  assert.equal(parsed.frontmatter["user-invocable"], false);
  assert.equal(parsed.frontmatter["argument-hint"], "<issue>");
  assert.equal(parsed.frontmatter.arguments, "issue branch");
  assert.equal(parsed.body_markdown.trim(), "# Body\nHello $ARGUMENTS");
});
