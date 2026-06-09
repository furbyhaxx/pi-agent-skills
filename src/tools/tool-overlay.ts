import { RESERVED_SKILL_TOOL_NAME } from "../constants.js";
import type { ActiveSkillInstance } from "../types.js";

/** Compute effective tools from baseline + active skill overlays. */
export function computeEffectiveTools(options: {
  baseline_tools: string[];
  active_instances: Array<Pick<ActiveSkillInstance, "allowed_tools" | "disallowed_tools">>;
}): string[] {
  const allowed = new Set<string>();
  const disallowed = new Set<string>();

  for (const item of options.active_instances) {
    for (const tool of item.allowed_tools) allowed.add(tool);
    for (const tool of item.disallowed_tools) disallowed.add(tool);
  }

  const effective = new Set(options.baseline_tools);
  for (const tool of allowed) effective.add(tool);
  for (const tool of disallowed) effective.delete(tool);
  effective.add(RESERVED_SKILL_TOOL_NAME);
  return [...effective];
}
