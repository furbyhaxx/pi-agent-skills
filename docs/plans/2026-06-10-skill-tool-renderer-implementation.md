# Skill Tool Renderer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `skill` tool's ugly raw-JSON TUI fallback with a polished custom renderer while preserving the model-facing JSON payload and all existing runtime behavior.

**Architecture:** Keep the `skill` tool's LLM contract unchanged and add a renderer-focused helper module under `src/tools/skill-renderer.ts`. The tool will use structured `details` for TUI rendering, show a concise collapsed summary, and render a structured expanded view with root/entry metadata, argument previews, and a tree-style file hierarchy derived from the existing flat `tree[]` payload.

**Tech Stack:** TypeScript 6, Pi extension tool renderers, `@earendil-works/pi-tui`, `@earendil-works/pi-coding-agent`, Node test runner via `tsx`.

**Spec:** `docs/specs/2026-06-10-skill-tool-renderer-design.md`

---

## File Structure

| File | Responsibility | Action |
|---|---|---|
| `src/tools/skill-renderer.ts` | Renderer-only helpers for call/result rows, argument previewing, tree rendering, JSON fallback parsing | Create |
| `src/tools/skill-renderer.test.ts` | Unit tests for collapsed/expanded rendering and fallback behavior | Create |
| `src/tools/skill-tool.ts` | Wire `renderCall` and `renderResult` into the tool definition | Modify |
| `src/runtime/skills-runtime.ts` | Enrich `details` for activate/deactivate success/error states | Modify |
| `src/activation/activate-skill.ts` | Return richer renderer-facing activation details | Modify |
| `src/index.ts` | No functional changes expected unless type propagation requires it | Verify only |

---

### Task 1: Add renderer helper module and failing tests

**Files:**
- Create: `src/tools/skill-renderer.ts`
- Create: `src/tools/skill-renderer.test.ts`

- [ ] **Step 1: Write the failing renderer tests**

Create `src/tools/skill-renderer.test.ts`:

```ts
import test from "node:test";
import assert from "node:assert/strict";

import {
  buildSkillArgsPreview,
  buildSkillTreeLines,
  parseSkillResultFallback,
} from "./skill-renderer.js";

test("buildSkillArgsPreview keeps short single-line args inline", () => {
  const preview = buildSkillArgsPreview("foo bar", 40);
  assert.deepEqual(preview, {
    inline: "foo bar",
    overflowLines: [],
  });
});

test("buildSkillArgsPreview moves multiline args to overflow lines", () => {
  const preview = buildSkillArgsPreview("first line\nsecond line", 20);
  assert.equal(preview.inline, undefined);
  assert.deepEqual(preview.overflowLines, [
    "args: first line",
    "second line",
  ]);
});

test("buildSkillTreeLines renders a tree-style hierarchy from flat paths", () => {
  const lines = buildSkillTreeLines([
    "README.md",
    "SKILL.md",
    "references/config-and-paths.md",
    "references/events-reference.md",
  ]);

  assert.deepEqual(lines, [
    "• README.md",
    "• SKILL.md",
    "• references/",
    "  • config-and-paths.md",
    "  • events-reference.md",
  ]);
});

test("parseSkillResultFallback parses JSON content from legacy tool output", () => {
  const fallback = parseSkillResultFallback(`{
  "skill": "demo",
  "root": "/tmp/demo",
  "entry": "/tmp/demo/SKILL.md",
  "resolve_from": "/tmp/demo",
  "tree": ["SKILL.md"]
}`);

  assert.equal(fallback?.skill_name, "demo");
  assert.equal(fallback?.root, "/tmp/demo");
  assert.deepEqual(fallback?.tree, ["SKILL.md"]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
npm run test:unit -- src/tools/skill-renderer.test.ts
```

Expected: FAIL because `src/tools/skill-renderer.ts` does not exist.

- [ ] **Step 3: Write minimal renderer helper module**

Create `src/tools/skill-renderer.ts` with:

```ts
export interface SkillArgsPreview {
  inline?: string;
  overflowLines: string[];
}

export interface ParsedSkillRendererFallback {
  skill_name: string;
  root?: string;
  entry?: string;
  tree: string[];
  tree_truncated: boolean;
}

function truncateLine(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, Math.max(0, maxChars - 1))}…`;
}

export function buildSkillArgsPreview(argumentsText: string | undefined, maxInlineChars: number): SkillArgsPreview {
  if (!argumentsText) {
    return { overflowLines: [] };
  }

  const lines = argumentsText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) {
    return { overflowLines: [] };
  }

  if (lines.length === 1 && lines[0]!.length <= maxInlineChars) {
    return { inline: lines[0], overflowLines: [] };
  }

  const previewLines = lines.slice(0, 2).map((line) => truncateLine(line, maxInlineChars));
  const [first = "", second] = previewLines;
  return {
    overflowLines: [
      `args: ${first}`,
      ...(second ? [second] : []),
    ],
  };
}

export function buildSkillTreeLines(paths: string[]): string[] {
  const roots = new Map<string, string[]>();
  const topLevel: string[] = [];

  for (const path of paths) {
    const parts = path.split("/");
    if (parts.length === 1) {
      topLevel.push(`• ${parts[0]}`);
      continue;
    }
    const [root, ...rest] = parts;
    const existing = roots.get(root) ?? [];
    existing.push(rest.join("/"));
    roots.set(root, existing);
  }

  topLevel.sort();
  const grouped = [...roots.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const [root, children] of grouped) {
    topLevel.push(`• ${root}/`);
    for (const child of [...children].sort((a, b) => a.localeCompare(b))) {
      topLevel.push(`  • ${child}`);
    }
  }

  return topLevel;
}

export function parseSkillResultFallback(text: string): ParsedSkillRendererFallback | undefined {
  try {
    const parsed = JSON.parse(text) as {
      skill?: string;
      root?: string;
      entry?: string;
      tree?: string[];
      tree_truncated?: boolean;
    };
    if (typeof parsed.skill !== "string") return undefined;
    return {
      skill_name: parsed.skill,
      root: typeof parsed.root === "string" ? parsed.root : undefined,
      entry: typeof parsed.entry === "string" ? parsed.entry : undefined,
      tree: Array.isArray(parsed.tree) ? parsed.tree.filter((item): item is string => typeof item === "string") : [],
      tree_truncated: parsed.tree_truncated === true,
    };
  } catch {
    return undefined;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:

```bash
npm run test:unit -- src/tools/skill-renderer.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/skill-renderer.ts src/tools/skill-renderer.test.ts
git commit -m "feat(renderer): add skill tool renderer helpers"
```

---

### Task 2: Enrich `details` for renderer-friendly activate/deactivate states

**Files:**
- Modify: `src/activation/activate-skill.ts`
- Modify: `src/runtime/skills-runtime.ts`
- Test: `src/runtime/skills-runtime.test.ts`

- [ ] **Step 1: Write the failing runtime test for renderer details**

Add this test to `src/runtime/skills-runtime.test.ts`:

```ts
test("registered runtime activation returns renderer-friendly details", async () => {
  const runtime = createRuntimeHarness();
  const result = await runtime.activateDemoSkill();
  const details = result.details as Record<string, unknown>;

  assert.equal(details.action, "activate");
  assert.equal(details.skill_name, "demo-skill");
  assert.equal(details.success, true);
  assert.equal(details.summary, "Successfully loaded skill");
  assert.equal(typeof details.root, "string");
  assert.equal(typeof details.entry, "string");
  assert.ok(Array.isArray(details.tree));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
npm run test:unit -- src/runtime/skills-runtime.test.ts
```

Expected: FAIL because current `details` only contain branch state.

- [ ] **Step 3: Implement renderer-facing details**

Modify `src/activation/activate-skill.ts` so the return type becomes:

```ts
Promise<{
  instance: ActiveSkillInstance;
  content_text: string;
  diagnostics: SkillDiagnostic[];
  next_state: SkillsBranchState;
  render_details: {
    action: "activate";
    skill_name: string;
    success: true;
    summary: "Successfully loaded skill";
    root: string;
    entry: string;
    tree: string[];
    tree_truncated: boolean;
    arguments_text?: string;
  };
}>
```

Set `render_details` to:

```ts
const render_details = {
  action: "activate" as const,
  skill_name: options.definition.name,
  success: true as const,
  summary: "Successfully loaded skill" as const,
  root: options.definition.base_dir,
  entry: options.definition.location,
  tree: tree.tree,
  tree_truncated: tree.tree_truncated,
  ...(options.arguments_text ? { arguments_text: options.arguments_text } : {}),
};
```

Then in `src/runtime/skills-runtime.ts`, when activation succeeds, change the returned details from:

```ts
details: createPersistedSkillToolDetails(this.state)
```

to:

```ts
details: {
  ...activated.render_details,
  active_skills_after: this.state.active_order,
  ...createPersistedSkillToolDetails(this.state),
}
```

Likewise change deactivate success details from:

```ts
details: createPersistedSkillToolDetails(this.state)
```

to:

```ts
details: {
  action: "deactivate",
  skill_name: options.name,
  success: true,
  summary: "Skill deactivated",
  active_skills_after: this.state.active_order,
  ...createPersistedSkillToolDetails(this.state),
}
```

And in activation error handling, include:

```ts
this.diagnostics = [...this.diagnostics, createSkillDiagnostic({ ... })];
const summary = message.includes("shell substitution")
  ? "Failed to load skill"
  : "Failed to process skill";
throw Object.assign(error instanceof Error ? error : new Error(String(error)), {
  skillToolDetails: {
    action: "activate",
    skill_name: options.name,
    success: false,
    summary,
    error_message: message,
    ...(options.arguments_text ? { arguments_text: options.arguments_text } : {}),
  },
});
```

- [ ] **Step 4: Run test to verify it passes**

Run:

```bash
npm run test:unit -- src/runtime/skills-runtime.test.ts
npm run typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/activation/activate-skill.ts src/runtime/skills-runtime.ts src/runtime/skills-runtime.test.ts
git commit -m "feat(renderer): add renderer-friendly skill tool details"
```

---

### Task 3: Wire custom `renderCall` and `renderResult`

**Files:**
- Modify: `src/tools/skill-tool.ts`
- Modify: `src/tools/skill-renderer.ts`
- Test: `src/tools/skill-renderer.test.ts`

- [ ] **Step 1: Write the failing renderer behavior tests**

Append to `src/tools/skill-renderer.test.ts`:

```ts
import { renderSkillCallText, renderSkillResultLines } from "./skill-renderer.js";

test("renderSkillCallText keeps short args inline", () => {
  const text = renderSkillCallText({
    name: "extending-pi-agent",
    arguments_text: "foo bar",
  });
  assert.match(text, /skill\(extending-pi-agent, foo bar\)/);
});

test("renderSkillResultLines formats expanded activation metadata and tree", () => {
  const lines = renderSkillResultLines({
    action: "activate",
    skill_name: "extending-pi-agent",
    success: true,
    summary: "Successfully loaded skill",
    root: "/tmp/demo",
    entry: "/tmp/demo/SKILL.md",
    tree: [
      "README.md",
      "references/config-and-paths.md",
    ],
    tree_truncated: false,
    active_skills_after: ["extending-pi-agent"],
  }, { expanded: true });

  assert.ok(lines.some((line) => line.includes("Successfully loaded skill")));
  assert.ok(lines.some((line) => line.includes("Root:")));
  assert.ok(lines.some((line) => line.includes("Files:")));
  assert.ok(lines.some((line) => line.includes("references/")));
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
npm run test:unit -- src/tools/skill-renderer.test.ts
```

Expected: FAIL because the rendering functions do not exist.

- [ ] **Step 3: Implement render helpers and wire the tool**

Extend `src/tools/skill-renderer.ts` with:

```ts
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

export function renderSkillCallText(input: {
  name: string;
  arguments_text?: string;
}): string {
  const preview = buildSkillArgsPreview(input.arguments_text, 40);
  if (preview.inline) {
    return `skill(${input.name}, ${preview.inline})`;
  }
  return `skill(${input.name})`;
}

export function renderSkillResultLines(
  details: SkillRendererDetails,
  options: { expanded: boolean },
): string[] {
  const lines: string[] = [];
  const preview = buildSkillArgsPreview(details.arguments_text, 40);

  if (preview.inline === undefined) {
    for (const line of preview.overflowLines) {
      lines.push(`⎿ ${line}`);
    }
  }

  lines.push(`⎿ ${details.summary}`);

  if (!options.expanded) {
    return lines;
  }

  if (details.root) lines.push(``, `Root:  ${details.root}`);
  if (details.entry) lines.push(`Entry: ${details.entry}`);
  if (details.arguments_text) lines.push(`Arguments: ${details.arguments_text}`);
  if (details.tree && details.tree.length > 0) {
    lines.push(`Files:`);
    lines.push(...buildSkillTreeLines(details.tree));
    if (details.tree_truncated) lines.push(`(truncated)`);
  }
  if (details.active_skills_after && details.active_skills_after.length > 0) {
    lines.push(`Active skills now:`);
    for (const name of details.active_skills_after) {
      lines.push(`• ${name}`);
    }
  }
  if (details.error_message) {
    lines.push(`Error: ${details.error_message}`);
  }

  return lines;
}
```

Then modify `src/tools/skill-tool.ts` to:

- import `Text` from `@earendil-works/pi-tui`
- import `parseSkillResultFallback`, `renderSkillCallText`, `renderSkillResultLines` from `./skill-renderer.js`

Add inside the returned tool definition:

```ts
renderCall(args, theme) {
  const text = theme.fg("success", "● ") +
    theme.fg("toolTitle", theme.bold("skill")) +
    theme.fg("accent", renderSkillCallText({
      name: args.name,
      arguments_text: args.arguments_text,
    }).replace(/^skill/, ""));
  return new Text(text, 0, 0);
},

renderResult(result, options, theme) {
  const details = result.details as Record<string, unknown> | undefined;
  const structured = details && typeof details.skill_name === "string"
    ? details as unknown as import("./skill-renderer.js").SkillRendererDetails
    : (() => {
        const text = result.content[0];
        if (!text || text.type !== "text") return undefined;
        return parseSkillResultFallback(text.text);
      })();

  if (!structured) {
    const text = result.content[0];
    return new Text(text?.type === "text" ? text.text : "", 0, 0);
  }

  const lines = renderSkillResultLines({
    action: structured.action,
    skill_name: structured.skill_name,
    success: structured.success ?? !result.isError,
    summary: structured.summary ?? (result.isError ? "Failed to load skill" : "Skill updated"),
    error_message: structured.error_message,
    root: structured.root,
    entry: structured.entry,
    tree: structured.tree,
    tree_truncated: structured.tree_truncated,
    arguments_text: structured.arguments_text,
    active_skills_after: structured.active_skills_after,
  }, { expanded: options.expanded });

  const rendered = lines.map((line) => {
    if (line.startsWith("⎿ ")) {
      return theme.fg(result.isError ? "error" : "muted", line);
    }
    if (line.startsWith("Root:") || line.startsWith("Entry:") || line.startsWith("Arguments:")) {
      return theme.fg("muted", line);
    }
    if (line.startsWith("• ") || line.startsWith("  • ")) {
      return theme.fg("dim", line);
    }
    if (line === "Files:" || line === "Active skills now:") {
      return theme.fg("accent", line);
    }
    if (line.startsWith("Error:")) {
      return theme.fg("error", line);
    }
    return theme.fg("dim", line);
  }).join("\n");

  return new Text(rendered, 0, 0);
},
```

- [ ] **Step 4: Run tests to verify they pass**

Run:

```bash
npm run test:unit -- src/tools/skill-renderer.test.ts
npm run typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/tools/skill-renderer.ts src/tools/skill-renderer.test.ts src/tools/skill-tool.ts
git commit -m "feat(renderer): polish skill tool tui rendering"
```

---

### Task 4: Full verification in Pi

**Files:**
- Verify only; no new files required unless test adjustments are needed

- [ ] **Step 1: Run the focused unit tests**

Run:

```bash
npm run test:unit -- src/tools/skill-renderer.test.ts
```

Expected: PASS.

- [ ] **Step 2: Run the full package test suite**

Run:

```bash
npm test
```

Expected: PASS.

- [ ] **Step 3: Smoke-load extension in Pi**

Run:

```bash
pi --no-extensions -e ./src/index.ts --offline --no-approve -p "List your available tools briefly."
```

Expected: exit 0; `skill` tool still advertised.

- [ ] **Step 4: Manual TUI check**

In an interactive Pi session with the extension loaded:

1. Activate a skill with no args:
   ```json
   {"action":"activate","name":"extending-pi-agent"}
   ```
   Expected collapsed row:
   ```text
   ● skill(extending-pi-agent)
     ⎿ Successfully loaded skill
   ```

2. Activate a skill with args:
   ```json
   {"action":"activate","name":"extending-pi-agent","arguments_text":"foo bar baz"}
   ```
   Expected either inline collapsed args or overflow args preview depending on length.

3. Expand the tool result (`Ctrl+O`):
   Expected expanded structured view with Root, Entry, Files hierarchy, and no raw JSON dump.

4. Deactivate:
   ```json
   {"action":"deactivate","name":"extending-pi-agent"}
   ```
   Expected collapsed row:
   ```text
   ● skill(extending-pi-agent)
     ⎿ Skill deactivated
   ```

- [ ] **Step 5: Commit if any verification-only polish is needed**

If no code changes are required, no commit.
If small polish changes are required from manual verification, commit with:

```bash
git add <exact files>
git commit -m "fix(renderer): refine skill tool tui presentation"
```

---

## Self-Review

### Spec coverage

This plan covers the approved renderer design spec:

- custom `renderCall` + `renderResult`
- collapsed no-args / short-args / long-args behavior
- expanded structured rendering
- tree-style hierarchy from flat `tree[]`
- renderer-friendly `details`
- fallback parsing from legacy JSON content
- no change to model-facing JSON or prompt-side XML

### Placeholder scan

- No `TODO`, `TBD`, or “similar to Task N” shortcuts
- Exact file paths included
- Exact verification commands included
- All code-bearing steps include code blocks

### Type consistency

The plan keeps names consistent across files:

- `SkillRendererDetails`
- `renderSkillCallText`
- `renderSkillResultLines`
- `parseSkillResultFallback`
- `buildSkillArgsPreview`
- `buildSkillTreeLines`

## Execution Handoff

Plan complete and saved to `docs/plans/2026-06-10-skill-tool-renderer-implementation.md`.

Two execution options:

1. **Subagent-Driven (recommended)** - I dispatch a fresh subagent per task, review between tasks, fast iteration
2. **Inline Execution** - Execute tasks in this session using executing-plans, batch execution with checkpoints

Which approach?
