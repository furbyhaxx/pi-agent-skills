import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import {
  DEFAULT_SKILL_TREE_MAX_DEPTH,
  DEFAULT_SKILL_TREE_MAX_ENTRIES,
} from "../constants.js";

/**
 * Build a bounded relative-path tree rooted at a skill directory.
 */
export function buildSkillTree(root: string): {
  tree: string[];
  tree_truncated: boolean;
} {
  const tree: string[] = [];
  let tree_truncated = false;

  function walk(current: string, depth: number): void {
    if (depth > DEFAULT_SKILL_TREE_MAX_DEPTH || tree.length >= DEFAULT_SKILL_TREE_MAX_ENTRIES) {
      tree_truncated = true;
      return;
    }
    for (const entry of readdirSync(current)) {
      if ([".git", "node_modules"].includes(entry)) continue;
      const fullPath = join(current, entry);
      const relPath = relative(root, fullPath) || entry;
      tree.push(relPath);
      if (tree.length >= DEFAULT_SKILL_TREE_MAX_ENTRIES) {
        tree_truncated = true;
        return;
      }
      if (statSync(fullPath).isDirectory()) {
        walk(fullPath, depth + 1);
        if (tree_truncated) return;
      }
    }
  }

  walk(root, 0);
  return { tree, tree_truncated };
}
