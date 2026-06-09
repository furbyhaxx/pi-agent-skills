import { RESERVED_SKILL_TOOL_NAME } from "../constants.js";
import type { SkillsBranchState } from "../types.js";

/** Return a block reason if the tool is disallowed by any active skill instance. */
export function getDisallowedToolReason(
  branchState: SkillsBranchState,
  toolName: string,
): string | undefined {
  if (toolName === RESERVED_SKILL_TOOL_NAME) return undefined;
  for (const name of branchState.active_order) {
    const active = branchState.active[name];
    if (active?.disallowed_tools.includes(toolName)) {
      return `Tool '${toolName}' is hidden by active skill '${name}'.`;
    }
  }
  return undefined;
}
