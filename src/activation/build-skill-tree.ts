import { lstatSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import {
  DEFAULT_SKILL_TREE_MAX_DEPTH,
  DEFAULT_SKILL_TREE_MAX_ENTRIES,
} from "../constants.js";

/** Directory names that should never be exposed in model-visible skill trees. */
const SKILL_TREE_SKIP_DIRS = new Set([".git", "node_modules"]);

/**
 * Build a bounded relative-path tree rooted at a skill directory.
 *
 * The tree shape is intentionally file-only: directory entries are used for
 * traversal but are not emitted, so downstream consumers can treat each entry
 * as a readable skill-owned file path.
 */
export function buildSkillTree(root: string): {
  tree: string[];
  tree_truncated: boolean;
} {
  const tree: string[] = [];
  let tree_truncated = false;

  function walk(current: string, depth: number): void {
    let entries: string[];
    try {
      entries = readdirSync(current).sort();
    } catch {
      return;
    }

    for (const entry of entries) {
      if (SKILL_TREE_SKIP_DIRS.has(entry)) continue;
      const fullPath = join(current, entry);

      let stats: ReturnType<typeof lstatSync>;
      try {
        stats = lstatSync(fullPath);
      } catch {
        continue;
      }

      if (stats.isSymbolicLink()) continue;

      if (stats.isDirectory()) {
        if (depth >= DEFAULT_SKILL_TREE_MAX_DEPTH) {
          tree_truncated = true;
          continue;
        }
        walk(fullPath, depth + 1);
        if (tree.length >= DEFAULT_SKILL_TREE_MAX_ENTRIES) return;
        continue;
      }

      if (!stats.isFile()) continue;
      tree.push(relative(root, fullPath) || entry);
      if (tree.length >= DEFAULT_SKILL_TREE_MAX_ENTRIES) {
        tree_truncated = true;
        return;
      }
    }
  }

  walk(root, 0);
  return { tree, tree_truncated };
}
