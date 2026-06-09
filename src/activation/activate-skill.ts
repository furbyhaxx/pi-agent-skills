import type { ActiveSkillInstance, NormalizedSkillDefinition, SkillsBranchState } from "../types.js";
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
}): Promise<{ instance: ActiveSkillInstance; content_text: string; next_state: SkillsBranchState }> {
  const renderedArguments = renderSkillArguments({
    body_markdown: options.definition.body_markdown,
    argument_names: options.definition.arguments,
    arguments_text: options.arguments_text,
  });

  const renderedContent = await renderShellInjectedSkill({
    markdown: renderedArguments.rendered_content,
    cwd: options.definition.base_dir,
  });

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
    rendered_content: renderedContent,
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

  return { instance, content_text: payload.content_text, next_state };
}
