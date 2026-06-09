import test from "node:test";
import assert from "node:assert/strict";

import { renderSkillArguments } from "./render-arguments.js";

test("renders Pi-style numbered substitutions when $0 is absent", () => {
  const rendered = renderSkillArguments({
    body_markdown: "hello $1 $2 $@ ${@:2}",
    argument_names: ["issue", "branch"],
    arguments_text: "123 feature-x",
  });

  assert.equal(rendered.render_mode, "pi");
  assert.match(rendered.rendered_content, /hello 123 feature-x 123 feature-x feature-x/);
  assert.equal(rendered.parsed_arguments.issue, "123");
  assert.equal(rendered.parsed_arguments.branch, "feature-x");
});

test("renders Claude/Codex-style numbered substitutions when $0 is present", () => {
  const rendered = renderSkillArguments({
    body_markdown: "zero:$0 one:$1 all:$ARGUMENTS branch:$branch",
    argument_names: ["issue", "branch"],
    arguments_text: "123 feature-x",
  });

  assert.equal(rendered.render_mode, "claude-codex");
  assert.match(rendered.rendered_content, /zero:123 one:feature-x all:123 feature-x branch:feature-x/);
});
