import type { SkillsBranchState } from "../types.js";

/** Remove a skill from branch state and restore baseline tools if none remain. */
export function deactivateSkillInstance(options: {
  name: string;
  branch_state: SkillsBranchState;
}): SkillsBranchState {
  const active = { ...options.branch_state.active };
  delete active[options.name];
  const active_order = options.branch_state.active_order.filter((name) => name !== options.name);
  return {
    ...options.branch_state,
    active,
    active_order,
    effective_tools: active_order.length === 0 ? options.branch_state.baseline_tools : options.branch_state.effective_tools,
  };
}
