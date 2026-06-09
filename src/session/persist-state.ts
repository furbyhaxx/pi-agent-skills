import type { SkillsBranchState } from "../types.js";

/** Persisted details block written to `skill` tool results. */
export interface PersistedSkillToolDetails {
  branch_state: SkillsBranchState;
}

/** Build the tool-result details payload used for reconstruction. */
export function createPersistedSkillToolDetails(
  branch_state: SkillsBranchState,
): PersistedSkillToolDetails {
  return { branch_state };
}
