# pi-agent-skills Design

## Summary

`pi-agent-skills` is a Pi extension/package that provides a full Agent Skills compatibility layer on top of Pi's existing skill discovery and prompt infrastructure.

Its main goals are:

- replace `read SKILL.md` activation with a dedicated `skill` tool
- keep active skill instructions durable across long sessions and compaction
- support common advanced/frontmatter features used by Claude Code and Codex-style skills
- shape the visible/active tool registry while skills are active
- expose a `skills:` event bus so other Pi extensions can query and control runtime skill state

## Problem statement

Pi's current skill support is spec-acceptable but limited:

- skill activation relies on `read`, which is a weak fit for `SKILL.md` activation
- generic file reads can truncate or otherwise treat skill instructions like ordinary files
- active skills are not a first-class session concept
- active skill content is vulnerable to compaction drift
- advanced frontmatter commonly used by real-world skills is not fully supported
- other extensions cannot cleanly query or manipulate current skill state

## Goals

### Primary goals

1. Provide a dedicated skill activation/deactivation tool:
   - `skill({ action, name, arguments_text? })`
2. Preserve full rendered skill instructions across turns and compaction
3. Support a v1 full-compatibility subset of common advanced frontmatter
4. Support argument substitution compatible with Pi syntax and Claude/Codex syntax
5. Support activation-time shell substitution
6. Allow skills to enable/unhide or disable/hide tools while active
7. Provide `/skills` command and `skills:` event bus

### Secondary goals

- keep skill activation results compact for the model
- maintain branch-correct active skill state via session reconstruction
- align discovery with Pi's real effective skill-loading behavior

## Non-goals for v1

- `paths` frontmatter support
- dedicated `read_skill_resource` or `run_skill_script` tools
- subagent/fork frontmatter execution semantics
- model/effort override frontmatter
- arbitrary hook execution from skill frontmatter
- perfect coexistence with unrelated third-party runtime tool-registry mutation without bus cooperation

## Package layout

All extension code lives under `pi-agent-skills/src/**` with `src/index.ts` as the Pi entry point.

```text
pi-agent-skills/
  package.json
  README.md
  CHANGELOG.md
  src/
    index.ts
    constants.ts
    types.ts

    discovery/
      scan.ts
      parse-frontmatter.ts
      normalize-skill.ts
      resolve-effective-skills.ts

    registry/
      skill-registry.ts
      visibility.ts
      collisions.ts

    activation/
      activate-skill.ts
      deactivate-skill.ts
      render-arguments.ts
      render-shell-injection.ts
      build-skill-tree.ts
      build-activation-payload.ts

    session/
      reconstruct-state.ts
      persist-state.ts
      branch-state.ts

    prompt/
      active-skills-xml.ts
      inject-skill-content.ts
      patch-skill-guidance.ts

    tools/
      skill-tool.ts
      tool-overlay.ts
      tool-guards.ts

    commands/
      intercept-skill-command.ts
      skill-autocomplete.ts

    events/
      skills-bus.ts

    diagnostics/
      diagnostics.ts

    ui/
      skills-command.ts
```

## Discovery model

`pi-agent-skills` should align with Pi's effective skill-loading model rather than inventing a separate discovery universe.

### Canonical source of truth

The extension should treat Pi's resolved effective skill set as authoritative whenever available, including skills made available via:

- default Pi skill locations
- `.agents/skills/`
- `.pi/skills/`
- `skills[]` entries from settings
- package-provided skills
- extension-added skill roots via Pi resource discovery
- Pi trust rules for project-local resources

### Bootstrap behavior

Before the first normal turn, the extension may bootstrap a provisional registry from standard Pi/configured roots so autocomplete and explicit activation work early, but after Pi's effective skill set is available it must reconcile against that canonical set.

### Collision precedence

Use deterministic precedence:

1. project beats user
2. user beats package
3. within the same scope, keep a stable first winner and emit diagnostics for shadowed skills

## Supported frontmatter in v1

### Open-spec / Pi fields

- `name`
- `description`
- `license`
- `compatibility`
- `metadata`
- `allowed-tools`
- `disable-model-invocation`

### Compatibility fields

- `user-invocable`
- `argument-hint`
- `arguments`
- `when_to_use`
- `disallowed-tools`

### Field semantics

- `description` + `when_to_use` are combined for model-visible routing/catalog text
- `disable-model-invocation: true`
  - hides the skill from model-driven activation
  - still permits explicit activation
- `user-invocable: false`
  - hides the skill from user `/skill:` UX and autocomplete
  - does not by itself block model-driven activation
- `argument-hint`
  - autocomplete/UI hint only
- `arguments`
  - declares named positional placeholders for rendering
- `allowed-tools`
  - enables/unhides listed tools while the skill is active
- `disallowed-tools`
  - disables/hides listed tools while the skill is active

## Tool contract

The extension provides exactly one activation tool:

```ts
skill({
  action: "activate" | "deactivate",
  name: string,
  arguments_text?: string
})
```

### Activate semantics

Activation pipeline:

1. lookup normalized skill definition
2. enforce visibility/policy checks
3. render invocation arguments
4. execute shell substitutions
5. build skill root tree/manifest
6. create rendered activation payload
7. replace existing active instance of the same skill name
8. recompute effective tool overlay
9. persist resulting state
10. emit `skills:state-changed`

### Deactivate semantics

1. remove the active instance if present
2. no-op with acknowledgement if not present
3. recompute overlay
4. persist resulting state
5. emit `skills:state-changed`

## Tool result format

The `skill` tool should return **JSON text** to the model, not XML.

### Activate content example

```json
{
  "skill": "foo",
  "root": "/abs/path/to/foo",
  "entry": "/abs/path/to/foo/SKILL.md",
  "resolve_from": "/abs/path/to/foo",
  "tree": [
    "SKILL.md",
    "references/guide.md",
    "scripts/validate.py",
    "assets/template.json"
  ]
}
```

If bounded:

```json
{
  "skill": "foo",
  "root": "/abs/path/to/foo",
  "entry": "/abs/path/to/foo/SKILL.md",
  "resolve_from": "/abs/path/to/foo",
  "tree": [
    "SKILL.md",
    "references/guide.md",
    "scripts/validate.py"
  ],
  "tree_truncated": true
}
```

### Deactivate content example

```json
{
  "skill": "foo",
  "active": false,
  "active_skills": ["brainstorming"]
}
```

### Persisted details

The tool result `details` should store richer structured data for reconstruction:

- normalized skill metadata
- parsed arguments
- rendered skill content
- resource/script tree/manifest
- activation source
- tool overlay deltas
- truncation metadata
- resulting active-state snapshot

## Prompt behavior

### Available skills catalog

Keep prompt-side available skills in the existing XML-style representation Pi already uses.

### Active skill visibility

Inject a short XML prompt block showing active skills, for example:

```xml
<active_skills>
  <skill name="brainstorming" />
  <skill name="foo" />
</active_skills>
```

This is prompt state, not tool result state.

### Full active skill instructions

Inject the fully rendered active skill instructions into the turn context as plain text/markdown.

Do **not** convert full instructions into JSON or XML.

## Compaction-safe skill model

The extension should treat active skills as first-class session state.

### Persistence model

The authoritative persisted state is reconstructed from the most recent relevant `skill` tool result details on the branch.

### Reinjection model

On every `context` event:

1. reconstruct current active state from branch history
2. inject full rendered active skill content into context
3. inject the short `<active_skills>` XML summary

This ensures:

- no reliance on generic `read` for `SKILL.md`
- no truncation of skill instructions
- no silent compaction loss of still-active skills
- no repeated shell execution after activation

### Ordering

Inject active skill content in activation order, oldest to newest, so later activations can naturally override earlier guidance.

## Argument substitution compatibility

Support these substitution forms:

- `$ARGUMENTS`
- `$ARGUMENTS[N]`
- `$name`
- `$@`
- `${@:N}`
- `${@:N:L}`

### Numeric compatibility mode

Because Pi and Claude/Codex use different meanings for bare numeric substitutions:

- if `$0` appears anywhere in the skill content, interpret numeric placeholders in Claude/Codex mode:
  - `$0` = first arg
  - `$1` = second arg
- otherwise interpret numeric placeholders in Pi mode:
  - `$1` = first arg
  - `$2` = second arg

Emit a warning diagnostic if mixed syntax appears ambiguous.

## Shell substitution support

Support activation-time shell substitution using Claude-compatible syntax:

### Inline

```md
!`command`
```

### Fenced

````md
```!
command
multi-line command
```
````

### Execution policy

- execute **once at activation time only**
- store rendered output in persisted activation payload
- never rerun during reinjection
- if any shell substitution fails, activation fails hard

### Failure policy

Hard-fail activation with actionable error information including:

- skill name
- failing command snippet
- exit code
- stderr/stdout preview as useful

No partial activation and no soft substitution markers in v1.

## Active instance model

Use exactly one active instance per skill name.

- activating an already active skill replaces the prior active instance
- deactivation removes that instance cleanly

This prevents stacking multiple rendered variants of the same skill with different arguments.

## Tool overlay semantics

### `allowed-tools`

While a skill is active, listed tools should be:

- enabled
- unhidden
- advertised to the model

### `disallowed-tools`

While a skill is active, listed tools should be:

- disabled
- hidden
- runtime-blocked if called anyway

### Conflict rule

If a tool appears in both effective allowed and disallowed sets, `disallowed-tools` wins.

### Reserved tool

The `skill` tool must never be hidden or disabled by skill policy.

### Overlay model

Tool shaping is a skill-owned overlay over the session's baseline active tools:

- baseline tool set captured
- effective tool set = baseline + allowed - disallowed + reserved
- when the last active skill deactivates, restore baseline

### Known v1 caveat

Perfect coexistence with arbitrary third-party runtime tool-set mutation is not guaranteed unless those extensions cooperate with the `skills:` event bus. Runtime enforcement still protects disallowed tools.

## Event bus contract

Namespace: `skills:`

### Commands

- `skills:activate`
- `skills:deactivate`
- `skills:query-state`

### Broadcast

- `skills:state-changed`

### Example payloads

#### `skills:activate`

```ts
{
  name: string
  arguments_text?: string
  source?: "extension" | "system" | "user"
  reply?: (result: {
    ok: boolean
    error?: string
    active_skills?: string[]
  }) => void
}
```

#### `skills:deactivate`

```ts
{
  name: string
  source?: "extension" | "system" | "user"
  reply?: (result: {
    ok: boolean
    error?: string
    active_skills?: string[]
  }) => void
}
```

#### `skills:query-state`

```ts
{
  reply: (state: {
    discovered_skills: Array<...>
    active_skills: Array<...>
    effective_tools: string[]
    diagnostics: SkillDiagnostic[]
  }) => void
}
```

#### `skills:state-changed`

Broadcast current state plus:

```ts
last_action: {
  action: "activate" | "deactivate"
  name: string
  source: string
}
```

## Slash command UX

Intercept `/skill:name ...` before Pi's built-in skill expansion.

Behavior:

- validate `user-invocable`
- route through the same activation engine as the `skill` tool
- do not inject raw `SKILL.md` as a chat message
- optional autocomplete should show `argument-hint`

## `/skills` command

Include a `/skills` command in v1.

Recommended minimum behavior:

- list discovered skills
- show active skills
- show effective tool overlay summary
- surface diagnostics summary

This is primarily a debugging and introspection tool for users and future extensions.

## Diagnostics model

Diagnostics should be first-class structured data.

### Diagnostic kinds

- `parse-warning`
- `parse-error`
- `collision`
- `unknown-tool`
- `ambiguous-argument-syntax`
- `shell-injection-failure`
- `visibility-violation`
- `activation-error`

### Diagnostic fields

- `kind`
- `skill_name?`
- `path?`
- `message`
- `details?`

### Philosophy

- discovery problems mostly warn
- unknown tools in frontmatter warn, not fail discovery
- activation/rendering correctness failures fail when needed
- shell substitution failure always fails activation

## Testing strategy

### 1. Discovery and parsing

- loads skills from Pi-effective roots
- respects trust-derived project availability through Pi-effective set
- handles collisions deterministically
- parses compatibility frontmatter
- warns on malformed/ambiguous fields

### 2. Argument rendering

- `$ARGUMENTS`
- `$ARGUMENTS[N]`
- `$name`
- `$@`
- `${@:N}`
- `${@:N:L}`
- numeric compatibility heuristic
- mixed syntax warning cases

### 3. Activation runtime

- activate success
- replace same-name active instance
- deactivate success
- deactivate inactive skill is harmless
- rendered content persists in state
- shell substitution success
- shell substitution failure hard-fails activation
- skill tree/manifest building
- activation JSON result shape

### 4. Compaction-safe reconstruction

- reconstruct active state from branch
- reinject full rendered skill content each turn
- no rerun of shell substitution after reconstruction

### 5. Tool overlay

- `allowed-tools` unhides/enables tools
- `disallowed-tools` hides/disables tools
- `disallowed-tools` wins conflicts
- `skill` tool remains available always
- baseline restore after final deactivation
- runtime blocking for disallowed tools

### 6. Commands and events

- `/skill:name` interception
- autocomplete with `argument-hint`
- `/skills` introspection
- `skills:activate`
- `skills:deactivate`
- `skills:query-state`
- `skills:state-changed`

## Recommended implementation order

1. discovery + normalization
2. registry + diagnostics
3. session persistence/reconstruction
4. argument rendering
5. shell substitution
6. skill tree/manifest builder
7. `skill` tool
8. prompt patching + active-skills XML
9. context reinjection
10. tool overlay + runtime guards
11. slash interception + autocomplete
12. event bus
13. `/skills` command

## Acceptance criteria

v1 is complete when:

- skills can be activated and deactivated through the dedicated tool
- activation returns compact JSON with root + tree
- active skills remain effective across turns and compaction
- compatibility frontmatter works as specified above
- shell substitution renders once and hard-fails on error
- tool overlays work and never hide the `skill` tool
- `/skill:name` and `/skills` command UX work
- other extensions can query and control skill state through `skills:` events
