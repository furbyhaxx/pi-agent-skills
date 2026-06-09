/** Supported skill tool actions. */
export type SkillToolAction = "activate" | "deactivate";

/** Diagnostic kinds emitted by the package. */
export type SkillDiagnosticKind =
  | "parse-warning"
  | "parse-error"
  | "collision"
  | "unknown-tool"
  | "ambiguous-argument-syntax"
  | "shell-injection-failure"
  | "visibility-violation"
  | "activation-error";

/** Minimal normalized frontmatter supported by the runtime. */
export interface NormalizedSkillDefinition {
  /** Canonical skill name. */
  name: string;
  /** Routing description visible to the model. */
  description: string;
  /** Optional additional routing hints. */
  when_to_use?: string;
  /** Absolute path to the skill entrypoint. */
  location: string;
  /** Absolute skill root directory. */
  base_dir: string;
  /** Where Pi discovered the skill from. */
  source: string;
  /** Scope label used for precedence decisions. */
  scope: "project" | "user" | "package" | "temporary" | "unknown";
  /** Whether the model may invoke the skill implicitly. */
  disable_model_invocation: boolean;
  /** Whether the user should be able to invoke the skill directly. */
  user_invocable: boolean;
  /** UI hint for expected arguments. */
  argument_hint?: string;
  /** Named positional arguments. */
  arguments: string[];
  /** Tools to unhide while active. */
  allowed_tools: string[];
  /** Tools to hide while active. */
  disallowed_tools: string[];
  /** Optional compatibility note. */
  compatibility?: string;
  /** Optional license note. */
  license?: string;
  /** Optional arbitrary metadata. */
  metadata: Record<string, string>;
  /** Raw markdown body, without later activation rendering. */
  body_markdown: string;
}

/** Structured active instance stored in session state. */
export interface ActiveSkillInstance {
  /** Skill name. */
  name: string;
  /** Original activation source. */
  activation_source: "tool" | "slash" | "event";
  /** Raw arguments string supplied at activation time. */
  arguments_text?: string;
  /** Parsed named arguments. */
  parsed_arguments: Record<string, string>;
  /** Numeric substitution mode selected for the render. */
  render_mode: "pi" | "claude-codex";
  /** Fully rendered markdown instruction payload. */
  rendered_content: string;
  /** Relative-path manifest for the skill root. */
  skill_tree: string[];
  /** Whether the visible tree was truncated. */
  tree_truncated: boolean;
  /** Effective allowed tools for this instance. */
  allowed_tools: string[];
  /** Effective disallowed tools for this instance. */
  disallowed_tools: string[];
  /** Activation order for deterministic reinjection ordering. */
  activation_order: number;
  /** Skill root. */
  root: string;
  /** Skill entry. */
  entry: string;
}

/** Persisted branch state reconstructed from tool results. */
export interface SkillsBranchState {
  /** Active skills keyed by name. */
  active: Record<string, ActiveSkillInstance>;
  /** Activation ordering. */
  active_order: string[];
  /** Effective tools after overlay. */
  effective_tools: string[];
  /** Baseline active tools before skill overlays. */
  baseline_tools: string[];
}

/** Structured diagnostic emitted by the runtime. */
export interface SkillDiagnostic {
  /** Diagnostic kind. */
  kind: SkillDiagnosticKind;
  /** Optional skill name for context. */
  skill_name?: string;
  /** Optional file path for context. */
  path?: string;
  /** Human-readable description. */
  message: string;
  /** Optional structured extra details. */
  details?: Record<string, unknown>;
}
