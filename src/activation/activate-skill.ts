import type { ActiveSkillInstance, NormalizedSkillDefinition, SkillDiagnostic, SkillsBranchState } from "../types.js";
import { buildActivationPayload } from "./build-activation-payload.js";
import { buildSkillTree } from "./build-skill-tree.js";
import { renderSkillArguments } from "./render-arguments.js";
import { renderShellInjectedSkill } from "./render-shell-injection.js";

/**
 * Activate a skill definition and return model-visible JSON plus persisted state.
 */
export async function activateSkillInstance(options: {
  definition: NormalizedSkillDefinition;
  activation_source: ActiveSkillInstance["activation_source"];
  arguments_text?: string;
  baseline_tools: string[];
  activation_order: number;
}): Promise<{
  instance: ActiveSkillInstance;
  content_text: string;
  next_state: SkillsBranchState;
  diagnostics: SkillDiagnostic[];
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
}> {
  const shellRenderedBody = await renderShellInjectedSkill({
    markdown: options.definition.body_markdown,
    cwd: options.definition.base_dir,
  });

  const renderedArguments = renderSkillArguments({
    body_markdown: shellRenderedBody,
    argument_names: options.definition.arguments,
    arguments_text: options.arguments_text,
  });
  const diagnostics = renderedArguments.diagnostics.map((diagnostic) => ({
    ...diagnostic,
    skill_name: diagnostic.skill_name ?? options.definition.name,
    path: diagnostic.path ?? options.definition.location,
  }));

  const tree = buildSkillTree(options.definition.base_dir);
  const payload = buildActivationPayload({
    name: options.definition.name,
    root: options.definition.base_dir,
    entry: options.definition.location,
    tree: tree.tree,
    tree_truncated: tree.tree_truncated,
  });

  const instance: ActiveSkillInstance = {
    name: options.definition.name,
    activation_source: options.activation_source,
    arguments_text: options.arguments_text,
    parsed_arguments: renderedArguments.parsed_arguments,
    render_mode: renderedArguments.render_mode,
    rendered_content: renderedArguments.rendered_content,
    skill_tree: tree.tree,
    tree_truncated: tree.tree_truncated,
    allowed_tools: options.definition.allowed_tools,
    disallowed_tools: options.definition.disallowed_tools,
    activation_order: options.activation_order,
    root: options.definition.base_dir,
    entry: options.definition.location,
  };

  const next_state: SkillsBranchState = {
    active: { [instance.name]: instance },
    active_order: [instance.name],
    effective_tools: options.baseline_tools,
    baseline_tools: options.baseline_tools,
  };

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

  return { instance, content_text: payload.content_text, next_state, diagnostics, render_details };
}
