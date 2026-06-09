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

// This is the required hard-fail behavior.
test("fails when shell substitution exits non-zero", async () => {
  await assert.rejects(async () => {
    await renderShellInjectedSkill({
      markdown: "!`sh -c 'exit 7'`",
      cwd: process.cwd(),
    });
  });
});
