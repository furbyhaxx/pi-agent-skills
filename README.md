# @furbyhaxx/pi-agent-skills

Agent Skills compatibility layer for the Pi coding agent.

This extension adds an explicit Agent Skills activation runtime on top of Pi's built-in skill discovery. It lets the model, users, and other extensions activate skills, keeps active skill content available across compaction/session reconstruction, and applies skill-specific tool overlays.

## Installation

Install from GitHub with Pi:

```bash
pi install git:github.com/furbyhaxx/pi-agent-skills
```

Then start Pi normally. The package declares its extension entry point in `package.json`:

```json
{
  "pi": {
    "extensions": ["./src/index.ts"]
  }
}
```

For local development or a one-off smoke test, load the extension directly:

```bash
pi -e ./src/index.ts
```

## Features

- **Dedicated `skill` tool** — registers `skill({ action, name, arguments_text? })` for model-driven skill activation and deactivation.
- **Compaction-safe active skill reinjection** — active skills are persisted in session state and their rendered instructions are reinjected into context after compaction or branch reconstruction.
- **Compatibility frontmatter support** — parses and normalizes Agent Skills metadata including `user-invocable`, `argument-hint`, `arguments`, `when_to_use`, `allowed-tools`, `disallowed-tools`, `compatibility`, `license`, `metadata`, and Pi's `disable-model-invocation` visibility flag.
- **Argument substitution** — renders Pi-style placeholders (`$1`, `$name`, `$ARGUMENTS`, `$ARGUMENTS[n]`, `$@`, `${@:start[:length]}`) and Claude/Codex-style numeric placeholders when `$0` is present.
- **Activation-time shell substitution** — evaluates inline `!\`command\`` and fenced ```` ```! ```` shell substitutions with `bash -lc` in the skill directory. Non-zero exits, timeouts, or oversized output fail activation.
- **Tool overlay support** — active skills can add tools with `allowed-tools` and hide tools with `disallowed-tools`; the reserved `skill` tool remains available.
- **`/skills` introspection command** — shows discovered skills, active skills, effective tools, and diagnostic count.
- **Event bus integration** — supports `skills:activate`, `skills:deactivate`, `skills:query-state`, and emits `skills:state-changed` for extension-to-extension coordination.
- **Slash command interception** — `/skill:name optional args` activates user-invocable skills through the runtime and preserves the supplied argument text.
- **Autocomplete** — augments input autocomplete for `/skill:` entries when Pi exposes an autocomplete provider.

## Event bus API

Other extensions can coordinate through Pi's event bus:

```ts
pi.events.emit("skills:activate", {
  name: "my-skill",
  arguments_text: "optional args",
  source: "my-extension",
  reply(result) {
    // { ok: true, active_skills: [...] } or { ok: false, error, active_skills: [...] }
  },
});

pi.events.emit("skills:deactivate", {
  name: "my-skill",
  reply(result) {
    // activation state after deactivation
  },
});

pi.events.emit("skills:query-state", {
  reply(state) {
    // discovered_skills, active_skills, effective_tools, diagnostics, baseline_tools
  },
});

pi.events.on("skills:state-changed", (state) => {
  // emitted after activation/deactivation
});
```

## Development

```bash
npm install
npm test
npm run pack:dry
```
