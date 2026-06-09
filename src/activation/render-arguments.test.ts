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
  assert.deepEqual(rendered.diagnostics, []);
});

test("emits an ambiguous syntax diagnostic without changing Claude/Codex rendering", () => {
  const rendered = renderSkillArguments({
    body_markdown: "zero:$0 one:$1 slice:${@:2}",
    argument_names: ["first", "second", "third"],
    arguments_text: "alpha beta gamma",
  });

  assert.equal(rendered.render_mode, "claude-codex");
  assert.equal(rendered.rendered_content, "zero:alpha one:beta slice:beta gamma");
  assert.equal(rendered.diagnostics.length, 1);
  assert.equal(rendered.diagnostics[0]?.kind, "ambiguous-argument-syntax");
  assert.match(rendered.diagnostics[0]?.message ?? "", /Pi-only slice placeholders/);
});

test("renders indexed ARGUMENTS and ranged argument slices", () => {
  const rendered = renderSkillArguments({
    body_markdown: "indexed:$ARGUMENTS[1] range:${@:2:2}",
    argument_names: ["first", "second", "third"],
    arguments_text: "alpha beta gamma",
  });

  assert.equal(rendered.render_mode, "pi");
  assert.equal(rendered.rendered_content, "indexed:beta range:beta gamma");
  assert.deepEqual(rendered.diagnostics, []);
});
