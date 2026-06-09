import type { SkillsBranchState } from "../types.js";

/** Empty branch state used before the first activation. */
export const EMPTY_SKILLS_BRANCH_STATE: SkillsBranchState = {
  active: {},
  active_order: [],
  effective_tools: [],
  baseline_tools: [],
};
