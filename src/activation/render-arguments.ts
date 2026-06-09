import { createSkillDiagnostic, type SkillDiagnostic } from "../diagnostics/diagnostics.js";

/** Parameters for rendering skill argument substitutions. */
export interface RenderSkillArgumentsOptions {
  body_markdown: string;
  argument_names: string[];
  arguments_text?: string;
}

/** Structured result of skill argument rendering. */
export interface RenderSkillArgumentsResult {
  render_mode: "pi" | "claude-codex";
  rendered_content: string;
  parsed_arguments: Record<string, string>;
  diagnostics: SkillDiagnostic[];
}

function shellSplit(input: string | undefined): string[] {
  if (!input) return [];
  const matches = input.match(/(?:"([^"]*)"|'([^']*)'|(\S+))/g) ?? [];
  return matches.map((part) => part.replace(/^["']|["']$/g, ""));
}

function renderSlice(args: string[], startRaw: string, lengthRaw?: string): string {
  const start = Math.max(1, Number(startRaw));
  const startIndex = start - 1;
  const length = lengthRaw === undefined ? undefined : Number(lengthRaw);
  const slice = length === undefined
    ? args.slice(startIndex)
    : args.slice(startIndex, startIndex + length);
  return slice.join(" ");
}

/**
 * Render Pi-compatible and Claude/Codex-compatible argument substitutions.
 */
export function renderSkillArguments(
  options: RenderSkillArgumentsOptions,
): RenderSkillArgumentsResult {
  const args = shellSplit(options.arguments_text);
  const rawArguments = options.arguments_text ?? "";
  const parsed_arguments = Object.fromEntries(
    options.argument_names.map((name, index) => [name, args[index] ?? ""]),
  );

  const render_mode: "pi" | "claude-codex" = options.body_markdown.includes("$0")
    ? "claude-codex"
    : "pi";
  const diagnostics: SkillDiagnostic[] = [];
  if (render_mode === "claude-codex" && /\$[1-9]\d*\b/.test(options.body_markdown)) {
    diagnostics.push(createSkillDiagnostic({
      kind: "ambiguous-argument-syntax",
      message: "Mixed numeric argument syntax: $0 selects Claude/Codex mode while bare $1-style placeholders are also present.",
    }));
  }

  let rendered = options.body_markdown;
  rendered = rendered.replace(/\$\{@:(\d+)(?::(\d+))?\}/g, (_, startRaw: string, lengthRaw: string | undefined) =>
    renderSlice(args, startRaw, lengthRaw),
  );
  rendered = rendered.replace(/\$ARGUMENTS\[(\d+)\]/g, (_, raw: string) => args[Number(raw)] ?? "");
  rendered = rendered.replace(/\$ARGUMENTS/g, rawArguments);
  rendered = rendered.replace(/\$@/g, rawArguments);
  rendered = rendered.replace(/\$([A-Za-z_]\w*|\d+)/g, (match, name: string) => {
    if (/^\d+$/.test(name)) {
      const numeric = Number(name);
      if (render_mode === "claude-codex") {
        return args[numeric] ?? "";
      }
      if (numeric === 0) {
        return match;
      }
      return args[numeric - 1] ?? "";
    }
    return parsed_arguments[name] ?? match;
  });

  return {
    render_mode,
    rendered_content: rendered,
    parsed_arguments,
    diagnostics,
  };
}
