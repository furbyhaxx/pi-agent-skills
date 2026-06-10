# Skill Tool Renderer Design

## Goal

Polish the TUI rendering of the `skill` tool so it no longer falls back to a raw JSON dump and instead presents a concise, visually consistent activation/deactivation summary with a structured expanded view.

## Problem

The current `skill` tool uses Pi's fallback rendering, which displays the raw JSON activation payload directly in the transcript. This is technically correct for the model-facing tool result, but ugly for humans and inconsistent with the rest of Pi's polished TUI.

Current display example:

```text
skill
{
  "skill": "extending-pi-agent",
  "root": "...",
  "entry": "...",
  "resolve_from": "...",
  "tree": [ ... ]
}
```

Desired default appearance:

```text
● skill(extending-pi-agent)
  ⎿ Successfully loaded skill
```

The same tool should still preserve the JSON content contract for the model, while the TUI uses structured `details` for rendering.

## Scope

This change affects only the **TUI renderer and renderer-facing details payload** of the `skill` tool.

It must **not** change:

- the model-facing JSON `content` returned by the tool
- prompt-side XML such as `<available_skills>` or `<active_skills>`
- active skill reinjection behavior
- activation/deactivation semantics
- event bus semantics

## Design

## 1. Rendering strategy

Use custom `renderCall` and `renderResult` on the `skill` tool.

Do **not** use `renderShell: "self"`.

Reasoning:

- keeps the LLM contract unchanged
- integrates cleanly with Pi's default tool shell and expansion behavior
- allows a polished collapsed and expanded view without overengineering

## 2. Collapsed view

### No arguments

```text
● skill(extending-pi-agent)
  ⎿ Successfully loaded skill
```

### Short single-line arguments

```text
● skill(extending-pi-agent, foo bar)
  ⎿ Successfully loaded skill
```

### Long or multiline arguments

Keep the first line focused on the skill identity, then move the args preview to its own line:

```text
● skill(extending-pi-agent)
  ⎿ args: foo bar baz …
  ⎿ Successfully loaded skill
```

### Styling

- status dot:
  - green for success
  - red for error
  - accent/muted while pending
- `skill`: bold `toolTitle`
- skill name: `accent`
- args preview: `muted` / `dim`
- success summary: `muted`
- error summary: `error`

## 3. Expanded view

### Activation

Expanded output should show:

1. summary line
2. `Root: ...`
3. `Entry: ...`
4. optional `Arguments: ...`
5. `Files:` rendered as a tree-style hierarchy reconstructed from the flat `tree[]`
6. optional truncation note if `tree_truncated` is true
7. optional `Active skills now:` list

Example:

```text
● skill(extending-pi-agent)
  ⎿ Successfully loaded skill

  Root:  /home/.../.pi/skills/extending-pi-agent
  Entry: /home/.../.pi/skills/extending-pi-agent/SKILL.md
  Files:
    • README.md
    • SKILL.md
    • references/
      • config-and-paths.md
      • events-reference.md
      • examples-index.md
```

### Deactivation

Expanded output should show:

1. summary line
2. `Active skills now:`
3. bullet list of remaining active skills, if any

### Errors

Collapsed:

```text
● skill(extending-pi-agent)
  ⎿ Failed to load skill
```

Expanded:

- same header
- red summary line
- `Error: ...`
- optional arguments preview

## 4. Tree rendering

The renderer will receive a flat relative-path array in `details.tree`, for example:

```ts
[
  "README.md",
  "SKILL.md",
  "references/config-and-paths.md",
  "references/events-reference.md"
]
```

It should reconstruct a display hierarchy for TUI only:

```text
Files:
  • README.md
  • SKILL.md
  • references/
    • config-and-paths.md
    • events-reference.md
```

The underlying data contract stays flat.

## 5. Renderer-facing `details` contract

The tool should still return compact JSON `content` to the model, but enrich `details` so the TUI does not need to reverse-parse the JSON for normal rendering.

Recommended shape:

### Activation success

```ts
{
  action: "activate",
  skill_name: string,
  success: true,
  summary: "Successfully loaded skill",
  root: string,
  entry: string,
  tree: string[],
  tree_truncated: boolean,
  arguments_text?: string,
  active_skills_after: string[],
  branch_state: ...
}
```

### Deactivation success

```ts
{
  action: "deactivate",
  skill_name: string,
  success: true,
  summary: "Skill deactivated",
  active_skills_after: string[],
  branch_state: ...
}
```

### Error

```ts
{
  action: "activate" | "deactivate",
  skill_name: string,
  success: false,
  summary: string,
  error_message: string,
  arguments_text?: string,
  branch_state?: ...
}
```

## 6. Fallback behavior

If `details` are missing or come from older history:

1. attempt to parse JSON from `content[0].text`
2. if parse succeeds, show a basic structured rendering
3. otherwise fall back to raw text rendering

This preserves older session history readability.

## 7. File layout

Add a focused helper module:

- `src/tools/skill-renderer.ts`

Responsibilities:

- `renderCall`
- `renderResult`
- args preview truncation/splitting
- tree reconstruction for display
- fallback parsing from legacy content

`src/tools/skill-tool.ts` remains the thin tool-definition layer that wires the renderer into the tool.

## 8. Testing strategy

Add renderer-focused tests for:

- call rendering:
  - no args
  - short args inline
  - long/multiline args separated
- result rendering:
  - activate collapsed success
  - activate expanded success
  - deactivate collapsed success
  - deactivate expanded success
  - error collapsed
  - error expanded
- tree formatting:
  - flat paths become hierarchy
- fallback mode:
  - no details, parse JSON content

## Acceptance criteria

The design is successful when:

- the `skill` tool no longer shows raw JSON in normal TUI rendering
- collapsed view is compact and polished
- expanded view is structured and tree-based
- model-facing JSON content remains unchanged
- prompt-side XML / skill reinjection behavior remains unchanged
- renderer remains backward-compatible with older history via fallback parsing
