export interface SkillArgsPreview {
  inline?: string;
  overflowLines: string[];
}

export interface SkillRendererDetails {
  action: "activate" | "deactivate";
  skill_name: string;
  success: boolean;
  summary: string;
  error_message?: string;
  root?: string;
  entry?: string;
  tree?: string[];
  tree_truncated?: boolean;
  arguments_text?: string;
  active_skills_after?: string[];
}

export type ParsedSkillRendererFallback = SkillRendererDetails;

interface TreeNode {
  files: Set<string>;
  dirs: Map<string, TreeNode>;
}

function createTreeNode(): TreeNode {
  return { files: new Set(), dirs: new Map() };
}

function truncateLine(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(0, maxChars - 1))}…`;
}

function stringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((item): item is string => typeof item === "string");
}

export function buildSkillArgsPreview(argumentsText: string | undefined, maxChars: number): SkillArgsPreview {
  if (!argumentsText) return { overflowLines: [] };

  const lines = argumentsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return { overflowLines: [] };

  if (lines.length === 1 && lines[0]!.length <= maxChars) {
    return { inline: lines[0], overflowLines: [] };
  }

  const previewLines = lines.slice(0, 2).map((line) => truncateLine(line, maxChars));
  const overflowLines = [`args: ${previewLines[0] ?? ""}`];
  if (previewLines[1]) overflowLines.push(previewLines[1]);
  return { overflowLines };
}

export function buildSkillTreeLines(paths: string[]): string[] {
  const root = createTreeNode();
  for (const path of [...paths].sort((a, b) => a.localeCompare(b))) {
    const parts = path.split("/").map((part) => part.trim()).filter(Boolean);
    if (parts.length === 0) continue;

    let node = root;
    for (const dir of parts.slice(0, -1)) {
      const child = node.dirs.get(dir) ?? createTreeNode();
      node.dirs.set(dir, child);
      node = child;
    }
    node.files.add(parts.at(-1)!);
  }

  return renderTreeNode(root, 0);
}

function renderTreeNode(node: TreeNode, depth: number): string[] {
  const indent = "  ".repeat(depth);
  const lines: string[] = [];
  const entries = [
    ...[...node.files].map((name) => ({ kind: "file" as const, name })),
    ...[...node.dirs].map(([name, child]) => ({ kind: "dir" as const, name, child })),
  ].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

  for (const entry of entries) {
    if (entry.kind === "file") {
      lines.push(`${indent}• ${entry.name}`);
    } else {
      lines.push(`${indent}• ${entry.name}/`);
      lines.push(...renderTreeNode(entry.child, depth + 1));
    }
  }

  return lines;
}

export function parseSkillResultFallback(text: string): ParsedSkillRendererFallback | undefined {
  try {
    const parsed = JSON.parse(text) as unknown;
    if (typeof parsed !== "object" || parsed === null) return undefined;
    const record = parsed as Record<string, unknown>;
    if (typeof record.skill !== "string") return undefined;

    if (record.active === false) {
      return {
        action: "deactivate",
        skill_name: record.skill,
        success: true,
        summary: "Skill deactivated",
        active_skills_after: stringArray(record.active_skills) ?? [],
      };
    }

    return {
      action: "activate",
      skill_name: record.skill,
      success: true,
      summary: "Successfully loaded skill",
      root: typeof record.root === "string" ? record.root : undefined,
      entry: typeof record.entry === "string" ? record.entry : undefined,
      tree: stringArray(record.tree) ?? [],
      tree_truncated: record.tree_truncated === true,
    };
  } catch {
    return undefined;
  }
}

export function renderSkillCallText(input: {
  name: string;
  arguments_text?: string;
}): string {
  const preview = buildSkillArgsPreview(input.arguments_text, 40);
  return preview.inline ? `skill(${input.name}, ${preview.inline})` : `skill(${input.name})`;
}

export function renderSkillResultLines(
  details: SkillRendererDetails,
  options: { expanded: boolean },
): string[] {
  const lines: string[] = [];
  const preview = buildSkillArgsPreview(details.arguments_text, 40);

  if (!preview.inline) {
    for (const line of preview.overflowLines) lines.push(`⎿ ${line}`);
  }

  lines.push(`⎿ ${details.summary}`);

  if (!options.expanded) return lines;

  if (!details.success) {
    if (details.error_message) lines.push("", `Error: ${details.error_message}`);
    return lines;
  }

  if (details.action === "activate") {
    if (details.root) lines.push("", `Root:  ${details.root}`);
    if (details.entry) lines.push(`Entry: ${details.entry}`);
    if (details.arguments_text) lines.push(`Arguments: ${details.arguments_text}`);
    if (details.tree && details.tree.length > 0) {
      lines.push("Files:");
      lines.push(...buildSkillTreeLines(details.tree).map((line) => `  ${line}`));
      if (details.tree_truncated) lines.push("  … tree truncated");
    }
    if (details.active_skills_after && details.active_skills_after.length > 0) {
      lines.push("", "Active skills now:");
      for (const name of details.active_skills_after) {
        lines.push(`  • ${name}`);
      }
    }
    return lines;
  }

  lines.push("", "Active skills now:");
  for (const name of details.active_skills_after ?? []) {
    lines.push(`  • ${name}`);
  }

  return lines;
}

export function isSkillRendererDetails(value: unknown): value is SkillRendererDetails {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    (record.action === "activate" || record.action === "deactivate") &&
    typeof record.skill_name === "string" &&
    typeof record.success === "boolean" &&
    typeof record.summary === "string"
  );
}
