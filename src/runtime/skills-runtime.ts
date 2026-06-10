import {
  getAgentDir,
  loadSkills,
  type ExtensionAPI,
  type ExtensionContext,
  type Skill,
} from "@earendil-works/pi-coding-agent";
import type { AgentMessage } from "@earendil-works/pi-agent-core";
import type { AutocompleteProvider, AutocompleteSuggestions } from "@earendil-works/pi-tui";
import { readFileSync } from "node:fs";

import { activateSkillInstance } from "../activation/activate-skill.js";
import { deactivateSkillInstance } from "../activation/deactivate-skill.js";
import { buildSkillAutocompleteItems } from "../commands/skill-autocomplete.js";
import { RESERVED_SKILL_TOOL_NAME, SKILLS_STATE_CUSTOM_ENTRY_TYPE } from "../constants.js";
import { createSkillDiagnostic } from "../diagnostics/diagnostics.js";
import { normalizeSkillDefinition } from "../discovery/normalize-skill.js";
import { parseSkillMarkdown } from "../discovery/parse-frontmatter.js";
import { resolveEffectiveSkills } from "../discovery/resolve-effective-skills.js";
import { emitSkillsStateChanged } from "../events/skills-bus.js";
import { buildInjectedSkillContext } from "../prompt/inject-skill-content.js";
import { resolveSkillCollisions } from "../registry/collisions.js";
import { SkillRegistry } from "../registry/skill-registry.js";
import { isUserVisibleSkill } from "../registry/visibility.js";
import { createEmptySkillsBranchState } from "../session/branch-state.js";
import { reconstructSkillsBranchState } from "../session/reconstruct-state.js";
import { createPersistedSkillToolDetails } from "../tools/skill-tool.js";
import { getDisallowedToolReason } from "../tools/tool-guards.js";
import { computeEffectiveTools } from "../tools/tool-overlay.js";
import type { ActiveSkillInstance, NormalizedSkillDefinition, SkillDiagnostic, SkillsBranchState } from "../types.js";

export interface SkillsRuntimeSnapshot {
  discovered_skills: Array<{
    name: string;
    description: string;
    user_invocable: boolean;
    disable_model_invocation: boolean;
    source: string;
    scope: string;
    allowed_tools: string[];
    disallowed_tools: string[];
  }>;
  active_skills: Array<{
    name: string;
    arguments_text?: string;
    activation_source: string;
    activation_order: number;
    allowed_tools: string[];
    disallowed_tools: string[];
  }>;
  effective_tools: string[];
  diagnostics: SkillDiagnostic[];
  baseline_tools: string[];
}

export interface SkillActionResult {
  content_text: string;
  details: ReturnType<typeof createPersistedSkillToolDetails> & Record<string, unknown>;
}

type DiscoverySource = "bootstrap" | "effective";

const DISCOVERY_DIAGNOSTIC_KINDS = new Set(["parse-warning", "parse-error", "collision"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function branchEntries(ctx: ExtensionContext): Parameters<typeof reconstructSkillsBranchState>[0] {
  return ctx.sessionManager.getBranch() as unknown as Parameters<typeof reconstructSkillsBranchState>[0];
}

function normalizeLoadedSkills(skills: readonly Skill[], diagnostics: SkillDiagnostic[]): NormalizedSkillDefinition[] {
  const normalized: NormalizedSkillDefinition[] = [];
  for (const skill of skills) {
    try {
      const source = readFileSync(skill.filePath, "utf8");
      normalized.push(normalizeSkillDefinition(skill, parseSkillMarkdown(source)));
    } catch (error) {
      diagnostics.push(createSkillDiagnostic({
        kind: "parse-error",
        skill_name: skill.name,
        path: skill.filePath,
        message: error instanceof Error ? error.message : String(error),
      }));
    }
  }
  return normalized;
}

function duplicateDiagnostics(definitions: readonly NormalizedSkillDefinition[]): SkillDiagnostic[] {
  const groups = new Map<string, NormalizedSkillDefinition[]>();
  for (const definition of definitions) {
    const group = groups.get(definition.name) ?? [];
    group.push(definition);
    groups.set(definition.name, group);
  }

  const winners = new Map(
    resolveSkillCollisions([...definitions]).map((definition) => [definition.name, definition]),
  );
  const diagnostics: SkillDiagnostic[] = [];
  for (const [name, group] of groups) {
    if (group.length < 2) continue;
    const winner = winners.get(name);
    if (!winner) continue;
    for (const definition of group) {
      if (definition === winner) continue;
      diagnostics.push(createSkillDiagnostic({
        kind: "collision",
        skill_name: name,
        path: definition.location,
        message: `Duplicate skill '${name}' from ${definition.source} shadowed by ${winner.source}.`,
        details: { winner: winner.location, shadowed: definition.location },
      }));
    }
  }
  return diagnostics;
}

function isDiscoveryDiagnostic(diagnostic: SkillDiagnostic): boolean {
  return DISCOVERY_DIAGNOSTIC_KINDS.has(diagnostic.kind);
}

function diagnosticKey(diagnostic: SkillDiagnostic): string {
  return JSON.stringify({
    kind: diagnostic.kind,
    skill_name: diagnostic.skill_name,
    path: diagnostic.path,
    message: diagnostic.message,
    details: diagnostic.details,
  });
}

function dedupeDiagnostics(diagnostics: readonly SkillDiagnostic[]): SkillDiagnostic[] {
  const seen = new Set<string>();
  const result: SkillDiagnostic[] = [];
  for (const diagnostic of diagnostics) {
    const key = diagnosticKey(diagnostic);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(diagnostic);
  }
  return result;
}

function sanitizeToolList(tools: readonly string[], knownTools: ReadonlySet<string>, diagnostics: SkillDiagnostic[], skillName: string): string[] {
  const result: string[] = [];
  for (const tool of tools) {
    if (tool === RESERVED_SKILL_TOOL_NAME || knownTools.has(tool)) {
      result.push(tool);
      continue;
    }
    diagnostics.push(createSkillDiagnostic({
      kind: "unknown-tool",
      skill_name: skillName,
      message: `Skill '${skillName}' references unknown tool '${tool}'.`,
      details: { tool },
    }));
  }
  return [...new Set(result)];
}

function contextMessagesForSkillInjection(contents: string[]): AgentMessage[] {
  return contents.map((content) => ({
    role: "user" as const,
    content,
    timestamp: Date.now(),
  }));
}

function createSkillAutocompleteProvider(current: AutocompleteProvider, runtime: SkillsRuntime): AutocompleteProvider {
  return {
    async getSuggestions(lines, cursorLine, cursorCol, options): Promise<AutocompleteSuggestions | null> {
      const currentLine = lines[cursorLine] ?? "";
      const textBeforeCursor = currentLine.slice(0, cursorCol);
      const match = textBeforeCursor.match(/(?:^|\s)(\/skill:[^\s]*)$/);
      if (!match) return current.getSuggestions(lines, cursorLine, cursorCol, options);

      const prefix = match[1]!;
      const query = prefix.slice("/skill:".length).toLowerCase();
      const items = buildSkillAutocompleteItems(runtime.listDiscoveredSkills())
        .filter((item) => item.value.toLowerCase().startsWith(`/skill:${query}`));
      if (items.length === 0) return current.getSuggestions(lines, cursorLine, cursorCol, options);
      return { items, prefix };
    },

    applyCompletion(lines, cursorLine, cursorCol, item, prefix) {
      return current.applyCompletion(lines, cursorLine, cursorCol, item, prefix);
    },

    shouldTriggerFileCompletion(lines, cursorLine, cursorCol) {
      return current.shouldTriggerFileCompletion?.(lines, cursorLine, cursorCol) ?? true;
    },
  };
}

export class SkillsRuntime {
  private readonly registry = new SkillRegistry();
  private diagnostics: SkillDiagnostic[] = [];
  private state: SkillsBranchState = createEmptySkillsBranchState();
  private discoverySource: DiscoverySource | undefined;
  private autocompleteInstalled = false;

  listDiscoveredSkills(): NormalizedSkillDefinition[] {
    return this.registry.list();
  }

  bootstrap(ctx: ExtensionContext): void {
    if (this.discoverySource === "effective" || this.registry.list().length > 0) return;
    const diagnostics: SkillDiagnostic[] = [];
    try {
      const loaded = loadSkills({
        cwd: ctx.cwd,
        agentDir: getAgentDir(),
        skillPaths: [],
        includeDefaults: true,
      });
      for (const diagnostic of loaded.diagnostics) {
        diagnostics.push(createSkillDiagnostic({
          kind: diagnostic.type === "error" ? "parse-error" : diagnostic.type === "collision" ? "collision" : "parse-warning",
          path: diagnostic.path,
          message: diagnostic.message,
          details: diagnostic.collision ? { collision: diagnostic.collision } : undefined,
        }));
      }
      this.replaceRegistry(normalizeLoadedSkills(loaded.skills, diagnostics), diagnostics, "bootstrap");
    } catch (error) {
      this.replaceDiscoveryDiagnostics([
        createSkillDiagnostic({
          kind: "parse-error",
          message: `Skill bootstrap failed: ${error instanceof Error ? error.message : String(error)}`,
        }),
      ]);
    }
  }

  reconcileEffectiveSkills(skills: readonly Skill[] | undefined): void {
    if (!skills) return;
    const diagnostics: SkillDiagnostic[] = [];
    const effective = normalizeLoadedSkills(skills, diagnostics);
    const provisional = this.registry.list();
    const resolved = resolveEffectiveSkills(provisional, effective);
    if (effective.length === 0 && diagnostics.length === 0) return;
    this.replaceRegistry(resolved, diagnostics, effective.length > 0 ? "effective" : this.discoverySource ?? "bootstrap");
  }

  installAutocomplete(ctx: ExtensionContext): void {
    if (this.autocompleteInstalled) return;
    this.autocompleteInstalled = true;
    ctx.ui.addAutocompleteProvider((current) => createSkillAutocompleteProvider(current, this));
  }

  refreshFromSession(ctx: ExtensionContext): SkillsBranchState {
    this.state = reconstructSkillsBranchState(branchEntries(ctx));
    return this.state;
  }

  getState(): SkillsBranchState {
    return this.state;
  }

  snapshot(): SkillsRuntimeSnapshot {
    const active = this.state.active_order
      .map((name) => this.state.active[name])
      .filter((item): item is ActiveSkillInstance => Boolean(item));
    return {
      discovered_skills: this.registry.list().map((skill) => ({
        name: skill.name,
        description: skill.when_to_use ? `${skill.description} ${skill.when_to_use}` : skill.description,
        user_invocable: skill.user_invocable,
        disable_model_invocation: skill.disable_model_invocation,
        source: skill.source,
        scope: skill.scope,
        allowed_tools: skill.allowed_tools,
        disallowed_tools: skill.disallowed_tools,
      })),
      active_skills: active.map((skill) => ({
        name: skill.name,
        arguments_text: skill.arguments_text,
        activation_source: skill.activation_source,
        activation_order: skill.activation_order,
        allowed_tools: skill.allowed_tools,
        disallowed_tools: skill.disallowed_tools,
      })),
      effective_tools: [...this.state.effective_tools],
      diagnostics: [...this.diagnostics],
      baseline_tools: [...this.state.baseline_tools],
    };
  }

  async activate(options: {
    pi: ExtensionAPI;
    ctx: ExtensionContext;
    name: string;
    arguments_text?: string;
    activation_source: ActiveSkillInstance["activation_source"];
    event_source?: string;
    enforce_user_invocable?: boolean;
    enforce_model_invocation?: boolean;
  }): Promise<SkillActionResult> {
    this.bootstrap(options.ctx);
    this.refreshFromSessionPreservingMemory(options.ctx);
    const definition = this.registry.get(options.name);
    if (!definition) {
      throw this.activationError(options.name, `Unknown skill '${options.name}'.`, options.arguments_text);
    }
    if (options.enforce_user_invocable && !isUserVisibleSkill(definition)) {
      throw this.visibilityError(options.name, `Skill '${options.name}' is not user-invocable.`, options.arguments_text);
    }
    if (options.enforce_model_invocation && definition.disable_model_invocation) {
      throw this.visibilityError(options.name, `Skill '${options.name}' has disabled model invocation.`, options.arguments_text);
    }

    const knownTools = new Set(options.pi.getAllTools().map((tool) => tool.name));
    const activationDiagnostics: SkillDiagnostic[] = [];
    const sanitizedDefinition: NormalizedSkillDefinition = {
      ...definition,
      allowed_tools: sanitizeToolList(definition.allowed_tools, knownTools, activationDiagnostics, definition.name),
      disallowed_tools: sanitizeToolList(definition.disallowed_tools, knownTools, activationDiagnostics, definition.name),
    };
    this.diagnostics = [...this.diagnostics, ...activationDiagnostics];

    try {
      const baseline_tools = this.state.active_order.length > 0
        ? this.state.baseline_tools
        : this.captureBaselineTools(options.pi);
      const activation_order = Math.max(0, ...Object.values(this.state.active).map((item) => item.activation_order)) + 1;
      const activated = await activateSkillInstance({
        definition: sanitizedDefinition,
        activation_source: options.activation_source,
        arguments_text: options.arguments_text,
        baseline_tools,
        activation_order,
      });
      this.diagnostics = [...this.diagnostics, ...activated.diagnostics];

      const nextActive = { ...this.state.active, [activated.instance.name]: activated.instance };
      const nextOrder = [
        ...this.state.active_order.filter((name) => name !== activated.instance.name),
        activated.instance.name,
      ];
      this.state = this.recomputeState({
        active: nextActive,
        active_order: nextOrder,
        baseline_tools,
      });
      this.applyTools(options.pi);
      this.persistCustomState(options.pi);
      this.broadcast(options.pi, { action: "activate", name: options.name, source: options.event_source ?? options.activation_source });
      return {
        content_text: activated.content_text,
        details: {
          ...activated.render_details,
          active_skills_after: [...this.state.active_order],
          ...createPersistedSkillToolDetails(this.state),
        },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.diagnostics = [
        ...this.diagnostics,
        createSkillDiagnostic({
          kind: message.includes("shell substitution failed") ? "shell-injection-failure" : "activation-error",
          skill_name: options.name,
          message,
        }),
      ];
      throw Object.assign(error instanceof Error ? error : new Error(message), {
        skillToolDetails: {
          action: "activate" as const,
          skill_name: options.name,
          success: false as const,
          summary: message.includes("shell substitution failed") ? "Failed to load skill" : "Failed to process skill",
          error_message: message,
          ...(options.arguments_text ? { arguments_text: options.arguments_text } : {}),
          ...createPersistedSkillToolDetails(this.state),
        },
      });
    }
  }

  async deactivate(options: {
    pi: ExtensionAPI;
    ctx: ExtensionContext;
    name: string;
    event_source?: string;
  }): Promise<SkillActionResult> {
    this.refreshFromSessionPreservingMemory(options.ctx);
    const next = deactivateSkillInstance({ name: options.name, branch_state: this.state });
    this.state = this.recomputeState({
      active: next.active,
      active_order: next.active_order,
      baseline_tools: next.baseline_tools,
    });
    this.applyTools(options.pi);
    this.persistCustomState(options.pi);
    this.broadcast(options.pi, { action: "deactivate", name: options.name, source: options.event_source ?? "tool" });
    return {
      content_text: JSON.stringify({
        skill: options.name,
        active: false,
        active_skills: this.state.active_order,
      }),
      details: {
        action: "deactivate",
        skill_name: options.name,
        success: true,
        summary: "Skill deactivated",
        active_skills_after: [...this.state.active_order],
        ...createPersistedSkillToolDetails(this.state),
      },
    };
  }

  injectContext(ctx: ExtensionContext, messages: AgentMessage[]): AgentMessage[] | undefined {
    this.refreshFromSessionPreservingMemory(ctx);
    const injected = buildInjectedSkillContext(this.state);
    if (injected.length === 0) return undefined;
    return [...messages, ...contextMessagesForSkillInjection(injected)];
  }

  blockDisallowedTool(ctx: ExtensionContext, toolName: string): string | undefined {
    this.refreshFromSessionPreservingMemory(ctx);
    return getDisallowedToolReason(this.state, toolName);
  }

  handleQueryState(reply: (state: SkillsRuntimeSnapshot) => void): void {
    reply(this.snapshot());
  }

  private replaceRegistry(definitions: NormalizedSkillDefinition[], diagnostics: SkillDiagnostic[], source: DiscoverySource): void {
    const collisionDiagnostics = duplicateDiagnostics(definitions);
    const resolved = resolveSkillCollisions(definitions);
    this.registry.replaceAll(resolved);
    this.replaceDiscoveryDiagnostics([...diagnostics, ...collisionDiagnostics]);
    this.discoverySource = source;
  }

  private replaceDiscoveryDiagnostics(diagnostics: SkillDiagnostic[]): void {
    this.diagnostics = [
      ...this.diagnostics.filter((diagnostic) => !isDiscoveryDiagnostic(diagnostic)),
      ...dedupeDiagnostics(diagnostics),
    ];
  }

  private refreshFromSessionPreservingMemory(ctx: ExtensionContext): void {
    const reconstructed = reconstructSkillsBranchState(branchEntries(ctx));
    if (reconstructed.active_order.length > 0 || this.state.active_order.length === 0) {
      this.state = reconstructed;
    }
  }

  private captureBaselineTools(pi: ExtensionAPI): string[] {
    const active = pi.getActiveTools();
    const withoutReserved = active.filter((name) => name !== RESERVED_SKILL_TOOL_NAME);
    return [...new Set(withoutReserved)];
  }

  private recomputeState(options: {
    active: SkillsBranchState["active"];
    active_order: string[];
    baseline_tools: string[];
  }): SkillsBranchState {
    const activeInstances = options.active_order
      .map((name) => options.active[name])
      .filter((item): item is ActiveSkillInstance => Boolean(item));
    const effective_tools = computeEffectiveTools({
      baseline_tools: options.baseline_tools,
      active_instances: activeInstances,
    });
    return {
      active: options.active,
      active_order: options.active_order,
      baseline_tools: options.baseline_tools,
      effective_tools,
    };
  }

  applyTools(pi: ExtensionAPI): void {
    const known = new Set(pi.getAllTools().map((tool) => tool.name));
    const effective = this.state.effective_tools.filter((tool) => tool === RESERVED_SKILL_TOOL_NAME || known.has(tool));
    if (!effective.includes(RESERVED_SKILL_TOOL_NAME)) effective.push(RESERVED_SKILL_TOOL_NAME);
    pi.setActiveTools(effective);
    this.state = { ...this.state, effective_tools: effective };
  }

  private persistCustomState(pi: ExtensionAPI): void {
    pi.appendEntry(SKILLS_STATE_CUSTOM_ENTRY_TYPE, { branch_state: this.state });
  }

  private broadcast(pi: ExtensionAPI, last_action: { action: "activate" | "deactivate"; name: string; source: string }): void {
    const snapshot = this.snapshot();
    emitSkillsStateChanged(pi, {
      discovered_skills: snapshot.discovered_skills.map((skill) => ({
        name: skill.name,
        user_invocable: skill.user_invocable,
        disable_model_invocation: skill.disable_model_invocation,
        source: skill.source,
        scope: skill.scope,
      })),
      active_skills: snapshot.active_skills,
      effective_tools: snapshot.effective_tools,
      diagnostics: snapshot.diagnostics,
      last_action,
    });
  }

  private activationError(name: string, message: string, argumentsText?: string): Error {
    this.diagnostics = [
      ...this.diagnostics,
      createSkillDiagnostic({ kind: "activation-error", skill_name: name, message }),
    ];
    return Object.assign(new Error(message), {
      skillToolDetails: {
        action: "activate" as const,
        skill_name: name,
        success: false as const,
        summary: "Failed to load skill",
        error_message: message,
        ...(argumentsText ? { arguments_text: argumentsText } : {}),
        ...createPersistedSkillToolDetails(this.state),
      },
    });
  }

  private visibilityError(name: string, message: string, argumentsText?: string): Error {
    this.diagnostics = [
      ...this.diagnostics,
      createSkillDiagnostic({ kind: "visibility-violation", skill_name: name, message }),
    ];
    return Object.assign(new Error(message), {
      skillToolDetails: {
        action: "activate" as const,
        skill_name: name,
        success: false as const,
        summary: "Failed to load skill",
        error_message: message,
        ...(argumentsText ? { arguments_text: argumentsText } : {}),
        ...createPersistedSkillToolDetails(this.state),
      },
    });
  }
}

export function readSkillEventPayload(data: unknown): { name: string; arguments_text?: string; source?: string; reply?: (result: unknown) => void } | undefined {
  if (!isRecord(data) || typeof data.name !== "string") return undefined;
  return {
    name: data.name,
    arguments_text: typeof data.arguments_text === "string" ? data.arguments_text : undefined,
    source: typeof data.source === "string" ? data.source : undefined,
    reply: typeof data.reply === "function" ? data.reply as (result: unknown) => void : undefined,
  };
}

export function readQueryStatePayload(data: unknown): { reply: (state: SkillsRuntimeSnapshot) => void } | undefined {
  if (!isRecord(data) || typeof data.reply !== "function") return undefined;
  return { reply: data.reply as (state: SkillsRuntimeSnapshot) => void };
}
