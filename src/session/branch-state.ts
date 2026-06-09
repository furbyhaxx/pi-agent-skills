import type { SkillsBranchState } from "../types.js";

/**
 * Create a fresh empty branch state.
 *
 * Every call returns a new object so callers can safely mutate the result
 * without corrupting other consumers or future reconstructions.
 */
export function createEmptySkillsBranchState(): SkillsBranchState {
  return {
    active: {},
    active_order: [],
    effective_tools: [],
    baseline_tools: [],
  };
}
