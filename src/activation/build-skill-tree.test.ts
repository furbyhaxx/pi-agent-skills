import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

import { buildSkillTree } from "./build-skill-tree.js";
import {
  DEFAULT_SKILL_TREE_MAX_DEPTH,
  DEFAULT_SKILL_TREE_MAX_ENTRIES,
} from "../constants.js";

function withTempSkillDir(run: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), "pi-agent-skills-tree-"));
  try {
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function writeSkillFile(root: string, relativePath: string): void {
  const fullPath = join(root, relativePath);
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, relativePath);
}

test("buildSkillTree returns deterministic sorted file entries", () => {
  withTempSkillDir((root) => {
    writeSkillFile(root, "zeta.md");
    writeSkillFile(root, "alpha/gamma.md");
    writeSkillFile(root, "alpha/beta.md");
    writeSkillFile(root, "beta.md");

    assert.deepEqual(buildSkillTree(root), {
      tree: ["alpha/beta.md", "alpha/gamma.md", "beta.md", "zeta.md"],
      tree_truncated: false,
    });
  });
});

test("buildSkillTree skips .git and node_modules directories", () => {
  withTempSkillDir((root) => {
    writeSkillFile(root, "SKILL.md");
    writeSkillFile(root, ".git/config");
    writeSkillFile(root, "node_modules/package/index.js");

    assert.deepEqual(buildSkillTree(root), {
      tree: ["SKILL.md"],
      tree_truncated: false,
    });
  });
});

test("buildSkillTree truncates at the maximum depth", () => {
  withTempSkillDir((root) => {
    const deepestIncluded = `${Array.from(
      { length: DEFAULT_SKILL_TREE_MAX_DEPTH },
      (_, index) => `dir-${index}`,
    ).join("/")}/included.md`;
    const tooDeep = `${Array.from(
      { length: DEFAULT_SKILL_TREE_MAX_DEPTH + 1 },
      (_, index) => `dir-${index}`,
    ).join("/")}/too-deep.md`;
    writeSkillFile(root, deepestIncluded);
    writeSkillFile(root, tooDeep);

    assert.deepEqual(buildSkillTree(root), {
      tree: [deepestIncluded],
      tree_truncated: true,
    });
  });
});

test("buildSkillTree truncates at the maximum entry count", () => {
  withTempSkillDir((root) => {
    for (let index = 0; index < DEFAULT_SKILL_TREE_MAX_ENTRIES + 1; index += 1) {
      writeSkillFile(root, `file-${String(index).padStart(3, "0")}.md`);
    }

    const result = buildSkillTree(root);

    assert.equal(result.tree.length, DEFAULT_SKILL_TREE_MAX_ENTRIES);
    assert.equal(result.tree_truncated, true);
    assert.equal(result.tree[0], "file-000.md");
    assert.equal(
      result.tree.at(-1),
      `file-${String(DEFAULT_SKILL_TREE_MAX_ENTRIES - 1).padStart(3, "0")}.md`,
    );
  });
});

test("buildSkillTree excludes symlinked directories", () => {
  withTempSkillDir((root) => {
    const outsideRoot = mkdtempSync(join(tmpdir(), "pi-agent-skills-outside-"));
    try {
      writeSkillFile(root, "local.md");
      writeSkillFile(outsideRoot, "outside.md");
      symlinkSync(outsideRoot, join(root, "linked-outside"), "dir");

      assert.deepEqual(buildSkillTree(root), {
        tree: ["local.md"],
        tree_truncated: false,
      });
    } finally {
      rmSync(outsideRoot, { recursive: true, force: true });
    }
  });
});

test("buildSkillTree skips missing roots without throwing", () => {
  withTempSkillDir((root) => {
    assert.deepEqual(buildSkillTree(join(root, "missing")), {
      tree: [],
      tree_truncated: false,
    });
  });
});

test("buildSkillTree emits file-only paths without bare directories", () => {
  withTempSkillDir((root) => {
    writeSkillFile(root, "nested/child.md");
    writeSkillFile(root, "top.md");

    const result = buildSkillTree(root);

    assert.deepEqual(result.tree, ["nested/child.md", "top.md"]);
    assert.equal(result.tree.includes("nested"), false);
  });
});
