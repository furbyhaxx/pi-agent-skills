import test from "node:test";
import assert from "node:assert/strict";

import { renderShellInjectedSkill } from "./render-shell-injection.js";

test("renders inline and fenced shell substitutions", async () => {
  const rendered = await renderShellInjectedSkill({
    markdown: "echo !`printf hello`\n```!\nprintf world\n```",
    cwd: process.cwd(),
  });

  assert.match(rendered, /echo hello/);
  assert.match(rendered, /world/);
});

test("preserves literal dollar sequences in shell output", async () => {
  const rendered = await renderShellInjectedSkill({
    markdown: "inline !`printf '$& and $1 and $$'`\n```!\nprintf '$& and $1 and $$'\n```",
    cwd: process.cwd(),
  });

  assert.equal(rendered, "inline $& and $1 and $$\n$& and $1 and $$");
});

test("does not treat ordinary exclamation-backtick text inside fenced code examples as shell substitution", async () => {
  const markdown = [
    "```ts",
    "const value = `Hi, ${p.name}!`;",
    "const other = 1;",
    "```",
  ].join("\n");

  const rendered = await renderShellInjectedSkill({
    markdown,
    cwd: process.cwd(),
  });

  assert.equal(rendered, markdown);
});

// This is the required hard-fail behavior.
test("fails when shell substitution exits non-zero", async () => {
  await assert.rejects(async () => {
    await renderShellInjectedSkill({
      markdown: "!`sh -c 'exit 7'`",
      cwd: process.cwd(),
    });
  });
});
